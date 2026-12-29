const express = require('express');
const reportController = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadSingleReport } = require('../middleware/upload');
const validate = require('../middleware/validate');
const { idParamSchema, patientIdParamSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

router.post('/', authorize('PATIENT'), uploadSingleReport, reportController.uploadReport);
router.get('/', authorize('PATIENT'), reportController.listMyReports);
router.get(
  '/patient/:patientId',
  authorize('DOCTOR'),
  validate(patientIdParamSchema, 'params'),
  reportController.listPatientReports
);
router.get(
  '/:id/download',
  validate(idParamSchema, 'params'),
  reportController.downloadReport
);
router.delete(
  '/:id',
  authorize('PATIENT'),
  validate(idParamSchema, 'params'),
  reportController.deleteReport
);

module.exports = router;
