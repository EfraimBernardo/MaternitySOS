/**
 * ============================================================================
 * ROTAS DE ZONAS VULNERÁVEIS E VIAS (backend/src/routes/zones.routes.js)
 * ============================================================================
 * Endpoints sob /api/zones para consultar condições das estradas nos bairros
 * de Luanda, reportar bloqueios/alagamentos e validá-los pela Central.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador das zonas vulneráveis
const zonesController = require('../controllers/zones.controller');
// Middlewares de autenticação e RBAC
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Rotas públicas de leitura: qualquer pessoa/formulário pode consultar as vias e pontos de encontro em Luanda
router.get('/', zonesController.getZones);
router.get('/:id', zonesController.getZoneById);

// POST /api/zones/:id/report -> permite reportar estrada cortada ou alagada (autenticado ou anónimo)
router.post(
  '/:id/report',
  (req, res, next) => {
    // Se enviar token JWT, identifica o autor do reporte; senão permite envio anónimo
    if (req.headers['authorization']) {
      return authenticateToken(req, res, next);
    }
    next();
  },
  zonesController.reportRoadCondition
);

// PUT /api/zones/:id/verify -> operador/supervisor/admin valida oficialmente o estado da via e ponto de encontro
router.put(
  '/:id/verify',
  authenticateToken,
  authorizeRoles('operador', 'supervisor', 'administrador'),
  zonesController.verifyRoadCondition
);

// Exporta o roteador para /api/zones
module.exports = router;
