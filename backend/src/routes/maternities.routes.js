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

// GET /api/maternities -> lista todas as maternidades com vagas, médicos de turno e estado do bloco operatório
router.get('/', maternitiesController.getMaternities);
// GET /api/maternities/:id -> detalhes de uma maternidade específica
router.get('/:id', maternitiesController.getMaternityById);
// PUT /api/maternities/:id/capacity -> atualiza camas livres, estado do bloco cirúrgico e lotação
router.put(
  '/:id/capacity',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  maternitiesController.updateMaternityCapacity
);

// Exporta o roteador para /api/maternities
module.exports = router;
