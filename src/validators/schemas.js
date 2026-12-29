const Joi = require('joi');

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const APPOINTMENT_STATUSES = ['REQUESTED', 'ACCEPTED', 'REJECTED', 'COMPLETED'];

const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().trim().email().max(191).lowercase().required(),
  password: Joi.string().min(8).max(72).required(),
  role: Joi.string().valid('PATIENT', 'DOCTOR').required(),
  specialization: Joi.when('role', {
    is: 'DOCTOR',
    then: Joi.string().trim().min(2).max(120).required().messages({
      'any.required': 'Specialization is required when registering as a DOCTOR.',
    }),
    otherwise: Joi.forbidden().messages({
      'any.unknown': 'Specialization can only be provided for DOCTOR accounts.',
    }),
  }),
});

const loginSchema = Joi.object({
  email: Joi.string().trim().email().lowercase().required(),
  password: Joi.string().required(),
});

const doctorSearchQuerySchema = Joi.object({
  specialization: Joi.string().trim().max(120).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const updatePatientProfileSchema = Joi.object({
  date_of_birth: Joi.date().iso().max('now').allow(null).optional(),
  blood_group: Joi.string().valid(...BLOOD_GROUPS).allow(null).optional(),
  allergies: Joi.string().trim().max(2000).allow('', null).optional(),
}).min(1);

const createAppointmentSchema = Joi.object({
  doctor_id: Joi.number().integer().positive().required(),
  appointment_date: Joi.date().iso().greater('now').required().messages({
    'date.greater': 'appointment_date must be in the future.',
  }),
  reason: Joi.string().trim().min(3).max(2000).required(),
});

const listAppointmentsQuerySchema = Joi.object({
  status: Joi.string().valid(...APPOINTMENT_STATUSES).optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const updateAppointmentStatusSchema = Joi.object({
  status: Joi.string().valid('ACCEPTED', 'REJECTED', 'COMPLETED').required(),
});

const createNoteSchema = Joi.object({
  note: Joi.string().trim().min(2).max(5000).required(),
});

const idParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const patientIdParamSchema = Joi.object({
  patientId: Joi.number().integer().positive().required(),
});

const appointmentIdParamSchema = Joi.object({
  appointmentId: Joi.number().integer().positive().required(),
});

const reportTitleSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
});

module.exports = {
  registerSchema,
  loginSchema,
  doctorSearchQuerySchema,
  updatePatientProfileSchema,
  createAppointmentSchema,
  listAppointmentsQuerySchema,
  updateAppointmentStatusSchema,
  createNoteSchema,
  idParamSchema,
  patientIdParamSchema,
  appointmentIdParamSchema,
  reportTitleSchema,
};
