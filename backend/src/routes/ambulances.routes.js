/**
 * ============================================================================
 * ROTAS DE AMBULÂNCIAS (backend/src/routes/ambulances.routes.js)
 * ============================================================================
 * Endpoints sob /api/ambulances para listar viaturas, alterar disponibilidade
 * operacional e simular deslocamento GPS no mapa de Luanda.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador com a lógica das ambulâncias
const ambulancesController = require('../controllers/ambulances.controller');
// Middlewares de autenticação e controlo de perfis
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Exige login válido para todas as rotas de ambulâncias
router.use(authenticateToken);

// GET /api/ambulances -> lista todas as ambulâncias (INEMA, Bombeiros, Cruz Vermelha) e suas posições
router.get('/', ambulancesController.getAmbulances);
// GET /api/ambulances/:id -> consulta uma ambulância específica pelo ID
router.get('/:id', ambulancesController.getAmbulanceById);
// PUT /api/ambulances/:id/status -> atualiza o estado operacional da viatura (ex: Disponível, A caminho, Manutenção)
router.put(
  '/:id/status',
  authorizeRoles('equipa_emergencia', 'operador', 'supervisor', 'administrador'),
  ambulancesController.updateAmbulanceStatus
);
// POST /api/ambulances/:id/simulate-step -> avança a ambulância 1 passo GPS em direção ao destino (para demonstração)
router.post(
  '/:id/simulate-step',
  authorizeRoles('equipa_emergencia', 'operador', 'supervisor', 'administrador'),
  ambulancesController.simulateMovement
);

// Exporta o roteador para /api/ambulances
module.exports = router;
