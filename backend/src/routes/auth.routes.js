/**
 * ============================================================================
 * ROTAS DE AUTENTICAÇÃO (backend/src/routes/auth.routes.js)
 * ============================================================================
 * Define os endereços (endpoints) sob /api/auth para entrar no sistema e consultar
 * os dados do utilizador logado.
 * ============================================================================
 */

// Importa o framework Express e cria um mini-roteador modular
const express = require('express');
const router = express.Router();
// Importa as funções que processam cada pedido de autenticação
const authController = require('../controllers/auth.controller');
// Importa o middleware que valida o Token JWT
const { authenticateToken } = require('../middlewares/auth');

// Rota pública POST /api/auth/login -> valida email e palavra-passe e devolve o JWT
router.post('/login', authController.login);
// Rota pública POST /api/auth/demo-login -> login rápido em 1 clique por perfil (para demonstração e testes)
router.post('/demo-login', authController.demoLogin);
// Rota protegida GET /api/auth/me -> exige JWT válido e devolve o perfil atualizado do utilizador logado
router.get('/me', authenticateToken, authController.getMe);

// Exporta o roteador para ser montado no server.js em '/api/auth'
module.exports = router;
