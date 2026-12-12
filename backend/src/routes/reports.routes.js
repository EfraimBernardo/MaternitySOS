/**
 * ============================================================================
 * ROTAS DE RELATÓRIOS E AUDITORIA (backend/src/routes/reports.routes.js)
 * ============================================================================
 * Endpoints sob /api/reports para fornecer indicadores de desempenho (KPIs)
 * e os registos de auditoria (audit_logs) para supervisão e administração.
 * ============================================================================
 */

// Importa o Express e cria o roteador
const express = require('express');
const router = express.Router();
// Controlador de relatórios
const reportsController = require('../controllers/reports.controller');
// Middlewares de autenticação e RBAC
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Exige autenticação em todas as rotas de relatórios
router.use(authenticateToken);

// GET /api/reports/kpis -> estatísticas operacionais (total de ocorrências, tempos médios, por prioridade)
router.get(
  '/kpis',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  reportsController.getDashboardKPIs
);

// GET /api/reports/audit-logs -> histórico completo de ações no sistema (restrito a supervisor e administrador)
router.get(
  '/audit-logs',
  authorizeRoles('supervisor', 'administrador'),
  reportsController.getAuditLogs
);

// Exporta o roteador para /api/reports
module.exports = router;
