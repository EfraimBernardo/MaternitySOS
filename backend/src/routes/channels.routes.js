/**
 * ============================================================================
 * ROTAS DE CANAIS ALTERNATIVOS (backend/src/routes/channels.routes.js)
 * ============================================================================
 * Endpoints sob /api/channels para simular canais offline/baixa conectividade:
 * menu USSD (*114#), registo telefónico verbal (114) e histórico de SMS.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador dos canais (USSD, chamada 114 e SMS)
const channelsController = require('../controllers/channels.controller');
// Middlewares de autenticação e RBAC
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// POST /api/channels/ussd -> Simulador interativo USSD (*114#); acesso público para funcionar sem internet/login
router.post('/ussd', channelsController.handleUssdSession);

// POST /api/channels/phone-call -> Registo rápido de chamada verbal 114 preenchido pelo operador da central
router.post(
  '/phone-call',
  authenticateToken,
  authorizeRoles('operador', 'supervisor', 'administrador'),
  channelsController.createPhoneIntake
);

// GET /api/channels/sms -> Lista o histórico de SMS enviados e recebidos (requer login)
router.get('/sms', authenticateToken, channelsController.getSmsLogs);
// POST /api/channels/sms/send -> Regista/simula o envio de um novo SMS (requer login)
router.post('/sms/send', authenticateToken, channelsController.sendSms);

// Exporta o roteador para /api/channels
module.exports = router;
