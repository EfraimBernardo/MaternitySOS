/**
 * ============================================================================
 * ROTAS DE OCORRÊNCIAS E GESTÃO CLÍNICA (backend/src/routes/occurrences.routes.js)
 * ============================================================================
 */

const express = require('express');
const router = express.Router();
const occurrencesController = require('../controllers/occurrences.controller');
const { authenticateToken } = require('../middlewares/auth');
const { authorizeRoles } = require('../middlewares/rbac');

// Etapa 1 e 2: Criar nova ocorrência (Portal Web, Call Center 114, Admissão Direta)
router.post(
  '/',
  (req, res, next) => {
    if (req.headers['authorization']) {
      return authenticateToken(req, res, next);
    }
    next();
  },
  occurrencesController.createOccurrence
);

router.use(authenticateToken);

router.get('/', occurrencesController.getOccurrences);
router.get('/:id', occurrencesController.getOccurrenceById);

// Etapa 3: Triagem Obstétrica por 5 Cores
router.put(
  '/:id/triage',
  authorizeRoles('operador', 'supervisor', 'maternidade', 'administrador'),
  occurrencesController.validateTriage
);

// Etapa 4: Despacho de viatura de resgate
router.put(
  '/:id/dispatch',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  occurrencesController.dispatchAmbulance
);

// Etapa 5: Encaminhamento e aviso prévio à unidade hospitalar
router.put(
  '/:id/refer-maternity',
  authorizeRoles('operador', 'supervisor', 'equipa_emergencia', 'administrador'),
  occurrencesController.referToMaternity
);

// Etapas 4/5: Atualização operacional no terreno
router.put(
  '/:id/status',
  authorizeRoles('equipa_emergencia', 'operador', 'supervisor', 'administrador'),
  occurrencesController.updateOperationalStatus
);

// Etapa 6: Recepção e Admissão Hospitalar (com alocação opcional de leito)
router.put(
  '/:id/confirm-reception',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.confirmReception
);

// Gestão Clínica Hospitalar: Leitos, Sinais Vitais, Exames, Medicamentos e Alta
router.put(
  '/:id/bed',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.assignBed
);

router.post(
  '/:id/vitals',
  authorizeRoles('maternidade', 'equipa_emergencia', 'supervisor', 'administrador'),
  occurrencesController.addVitalSigns
);

router.post(
  '/:id/exams',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.requestExam
);

router.put(
  '/:id/exams/:examId',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.updateExam
);

router.post(
  '/:id/medications',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.prescribeMedication
);

router.put(
  '/:id/medications/:medId',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.updateMedicationStatus
);

router.put(
  '/:id/discharge',
  authorizeRoles('maternidade', 'supervisor', 'administrador'),
  occurrencesController.dischargePatient
);

// Contingência e supervisão
router.put(
  '/:id/flag-suspicious',
  authorizeRoles('operador', 'supervisor', 'administrador'),
  occurrencesController.flagSuspicious
);

router.put(
  '/:id/review-suspicious',
  authorizeRoles('supervisor', 'administrador'),
  occurrencesController.reviewSuspicious
);

module.exports = router;
