/**
 * ============================================================================
 * ROTAS DE MATERNIDADES (backend/src/routes/maternities.routes.js)
 * ============================================================================
 * Endpoints sob /api/maternities para consultar hospitais/maternidades de Luanda
 * e atualizar em tempo real a disponibilidade de camas e bloco cirúrgico.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador das maternidades
const maternitiesController = require('../controllers/maternities.controller');
// Middlewares de autenticação e RBAC
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Todas as rotas de maternidades exigem utilizador autenticado
router.use(authenticateToken);

router.get('/', maternitiesController.getMaternities);
router.get('/:id', maternitiesController.getMaternityById);
router.get('/:id/beds', maternitiesController.getMaternityBeds);
router.get('/:id/inventory', maternitiesController.getMaternityInventory);
router.put(
  '/:id/capacity',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  maternitiesController.updateMaternityCapacity
);
router.put(
  '/beds/:bedId',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  maternitiesController.updateBedStatus
);
router.put(
  '/inventory/:itemId',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  maternitiesController.updateInventoryItem
);

// Exporta o roteador para /api/maternities
module.exports = router;
