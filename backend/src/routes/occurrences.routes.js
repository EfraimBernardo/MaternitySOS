/**
 * ============================================================================
 * ROTAS DE OCORRÊNCIAS OBSTÉTRICAS (backend/src/routes/occurrences.routes.js)
 * ============================================================================
 * Define todos os endpoints sob /api/occurrences que conduzem uma emergência
 * pelas 6 etapas do ciclo completo (Solicitação -> Registo -> Triagem ->
 * Despacho -> Encaminhamento -> Recepção Hospitalar) e revisão de trotes.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Importa o controlador com toda a lógica das ocorrências
const occurrencesController = require('../controllers/occurrences.controller');
// Importa o verificador de JWT (quem é o utilizador)
const { authenticateToken } = require('../middlewares/auth');
// Importa o verificador de permissões RBAC (o que esse perfil pode fazer)
const { authorizeRoles } = require('../middlewares/rbac');

// Etapa 1 e 2: Criar nova ocorrência de emergência.
// Permite criar emergência tanto autenticado como anónimo (via formulários públicos de emergência sem login)
router.post(
  '/',
  (req, res, next) => {
    // Se o cabeçalho Authorization vier preenchido, valida o token para identificar quem pediu; senão segue como anónimo
    if (req.headers['authorization']) {
      return authenticateToken(req, res, next);
    }
    next();
  },
  occurrencesController.createOccurrence
);

// A partir daqui, TODAS as rotas abaixo exigem utilizador autenticado com JWT válido
router.use(authenticateToken);

// Lista todas as ocorrências visíveis para o perfil do utilizador (com filtros opcionais)
router.get('/', occurrencesController.getOccurrences);
// Obtém os detalhes completos de uma ocorrência específica pelo seu ID
router.get('/:id', occurrencesController.getOccurrenceById);

// Etapa 3: Triagem clínica e validação de prioridade (L1 Vermelho / L2 Amarelo / L3 Verde)
router.put(
  '/:id/triage',
  // Apenas operadores, supervisores ou administradores podem validar a triagem
  authorizeRoles('operador', 'supervisor', 'administrador'),
  occurrencesController.validateTriage
);

// Etapa 4: Despacho de Ambulância para o local da emergência
router.put(
  '/:id/dispatch',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  occurrencesController.dispatchAmbulance
);

// Etapa 5: Encaminhamento da grávida para uma Maternidade de destino
router.put(
  '/:id/refer-maternity',
  // A equipa de emergência no terreno também pode atualizar/indicar encaminhamento se necessário
  authorizeRoles('operador', 'supervisor', 'equipa_emergencia', 'administrador'),
  occurrencesController.referToMaternity
);

// Etapas 4 e 5: Atualização dos estados operacionais durante o socorro (ex: 'Em transporte', 'Chegou ao local')
router.put(
  '/:id/status',
  authorizeRoles('equipa_emergencia', 'operador', 'supervisor', 'administrador'),
  occurrencesController.updateOperationalStatus
);

// Etapa 6: Confirmação de Recepção Hospitalar pela maternidade (encerra o ciclo e liberta a ambulância)
router.put(
  '/:id/confirm-reception',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.confirmReception
);

// Marca uma ocorrência como suspeita de trote ou duplicada (envia para fila de revisão do supervisor)
router.put(
  '/:id/flag-suspicious',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  occurrencesController.flagSuspicious
);

// Revisão humana pelo supervisor para confirmar ou descartar suspeita de trote
router.put(
  '/:id/review-suspicious',
  authorizeRoles('supervisor', 'administrador'),
  occurrencesController.reviewSuspicious
);

// Exporta o roteador para /api/occurrences
module.exports = router;
