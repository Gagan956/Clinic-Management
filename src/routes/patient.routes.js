const express = require('express');
const patientController = require('../controllers/patient.controller');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updatePatientProfileSchema, patientIdParamSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

// Patient manages their own profile
router.get('/me', authorize('PATIENT'), patientController.getMyProfile);
router.put('/me', authorize('PATIENT'), validate(updatePatientProfileSchema), patientController.updateMyProfile);
router.patch('/me', authorize('PATIENT'), validate(updatePatientProfileSchema), patientController.updateMyProfile);

// Doctor views patient profile only with ACCEPTED or COMPLETED appointment
router.get(
  '/:patientId',
  authorize('DOCTOR'),
  validate(patientIdParamSchema, 'params'),
  patientController.getPatientProfileById
);

module.exports = router;
