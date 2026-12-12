/**
 * ============================================================================
 * ROTAS DE UTILIZADORES E TURNOS (backend/src/routes/users.routes.js)
 * ============================================================================
 * Endpoints sob /api/users para pesquisa de gestantes (respeitando privacidade),
 * gestão de contas pelo administrador e controlo de turnos dos operadores 114.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador de utilizadores
const usersController = require('../controllers/users.controller');
// Middlewares de autenticação e RBAC
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Exige login em todas as rotas de utilizadores
router.use(authenticateToken);

// GET /api/users/search-gravidas -> pesquisa de gestantes (cidadão vê apenas dados mínimos; equipa clínica vê pré-natal)
router.get('/search-gravidas', usersController.searchGravidas);

// Gestão de utilizadores (restrito exclusivamente ao perfil 'administrador')
router.get('/', authorizeRoles('administrador'), usersController.getUsers);
router.post('/', authorizeRoles('administrador'), usersController.createUser);

// GET /api/users/shifts -> lista as escalas/turnos ativos dos operadores na Central 114
router.get(
  '/shifts',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  usersController.getOperatorShifts
);

// PUT /api/users/my-shift-status -> permite ao operador alterar o seu estado (Disponível, Em atendimento, Pausa)
router.put(
  '/my-shift-status',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  usersController.updateOperatorStatus
);

// Exporta o roteador para /api/users
module.exports = router;
