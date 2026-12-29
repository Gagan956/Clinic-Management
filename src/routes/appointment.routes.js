const express = require('express');
const appointmentController = require('../controllers/appointment.controller');
const noteController = require('../controllers/note.controller');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createAppointmentSchema,
  listAppointmentsQuerySchema,
  updateAppointmentStatusSchema,
  createNoteSchema,
  idParamSchema,
  appointmentIdParamSchema,
} = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

// Appointments
router.post('/', authorize('PATIENT'), validate(createAppointmentSchema), appointmentController.createAppointment);
router.get('/', validate(listAppointmentsQuerySchema, 'query'), appointmentController.listAppointments);
router.get('/:id', validate(idParamSchema, 'params'), appointmentController.getAppointmentById);
router.patch(
  '/:id/status',
  authorize('DOCTOR'),
  validate(idParamSchema, 'params'),
  validate(updateAppointmentStatusSchema),
  appointmentController.updateAppointmentStatus
);

// Doctor notes scoped to an appointment
router.post(
  '/:appointmentId/notes',
  authorize('DOCTOR'),
  validate(appointmentIdParamSchema, 'params'),
  validate(createNoteSchema),
  noteController.addNote
);
router.get(
  '/:appointmentId/notes',
  validate(appointmentIdParamSchema, 'params'),
  noteController.listNotes
);

module.exports = router;
