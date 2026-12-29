
const { db } = require('../config/db');
const emailService = require('../services/email.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, AppError } = require('../utils/apiResponse');

const ALLOWED_TRANSITIONS = {
  REQUESTED: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['COMPLETED'],
  REJECTED: [],
  COMPLETED: [],
};

function toMysqlDateTime(dateInput) {
  const date = new Date(dateInput);

  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, 'Invalid appointment date.');
  }

  return date.toISOString().slice(0, 19).replace('T', ' ');
}

// Email errors must not affect appointment operations
async function sendEmailSafely(emailFunction, payload) {
  try {
    const result = await emailFunction(payload);

    if (result?.sent) return 'SENT';
    if (result?.fallback) return 'LOGGED_TO_CONSOLE';

    return 'SKIPPED';
  } catch (error) {
    console.error(
      'Appointment email notification failed:',
      error.message
    );
    return 'FAILED';
  }
}

/**
 * Create a new appointment
 */
const createAppointment = asyncHandler(async (req, res) => {
  const { doctor_id, appointment_date, reason } = req.body;
  const patientId = req.user.id;

  const [doctorRows] = await db.execute(
    `SELECT u.id, u.name, u.email, d.specialization
     FROM users u
     INNER JOIN doctor_profiles d ON d.user_id = u.id
     WHERE u.id = ? AND u.role = 'DOCTOR'`,
    [doctor_id]
  );

  if (doctorRows.length === 0) {
    throw new AppError(404, 'Doctor not found.');
  }

  const doctor = doctorRows[0];

  const [patientRows] = await db.execute(
    'SELECT id, name, email FROM users WHERE id = ?',
    [patientId]
  );

  if (patientRows.length === 0) {
    throw new AppError(404, 'Patient not found.');
  }

  const patient = patientRows[0];
  const mysqlDate = toMysqlDateTime(appointment_date);

  const [result] = await db.execute(
    `INSERT INTO appointments
      (patient_id, doctor_id, appointment_date, reason, status)
     VALUES (?, ?, ?, ?, 'REQUESTED')`,
    [patientId, doctor_id, mysqlDate, reason]
  );

  const [createdRows] = await db.execute(
    `SELECT a.id, a.patient_id, a.doctor_id, a.appointment_date,
            a.reason, a.status, a.created_at, a.updated_at,
            p.name AS patient_name,
            d.name AS doctor_name,
            dp.specialization AS doctor_specialization
     FROM appointments a
     INNER JOIN users p ON p.id = a.patient_id
     INNER JOIN users d ON d.id = a.doctor_id
     INNER JOIN doctor_profiles dp ON dp.user_id = d.id
     WHERE a.id = ?`,
    [result.insertId]
  );

  const emailStatus = await sendEmailSafely(
    emailService.sendNewAppointmentNotification,
    {
      doctorEmail: doctor.email,
      doctorName: doctor.name,
      patientName: patient.name,
      appointmentDate: appointment_date,
      reason,
    }
  );

  return sendSuccess(res, 201, 'Appointment requested successfully.', {
    appointment: createdRows[0],
    email_notification: emailStatus,
  });
});

/**
 * List appointments
 */
const listAppointments = asyncHandler(async (req, res) => {
  const { status } = req.query;

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, parseInt(req.query.limit, 10) || 10)
  );

  const offset = (page - 1) * limit;

  const conditions = [
    req.user.role === 'PATIENT'
      ? 'a.patient_id = ?'
      : 'a.doctor_id = ?',
  ];

  const params = [req.user.id];

  if (status) {
    if (!Object.hasOwn(ALLOWED_TRANSITIONS, status)) {
      throw new AppError(400, 'Invalid appointment status.');
    }

    conditions.push('a.status = ?');
    params.push(status);
  }

  const whereClause = conditions.join(' AND ');

  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total
     FROM appointments a
     WHERE ${whereClause}`,
    params
  );

  const total = Number(countRows[0].total);

  const [appointments] = await db.query(
    `SELECT a.id, a.patient_id, a.doctor_id,
            a.appointment_date, a.reason, a.status,
            a.created_at, a.updated_at,
            p.name AS patient_name, p.email AS patient_email,
            d.name AS doctor_name, d.email AS doctor_email,
            dp.specialization AS doctor_specialization,
            (SELECT COUNT(*) FROM doctor_notes dn
             WHERE dn.appointment_id = a.id) AS notes_count
     FROM appointments a
     INNER JOIN users p ON p.id = a.patient_id
     INNER JOIN users d ON d.id = a.doctor_id
     INNER JOIN doctor_profiles dp ON dp.user_id = d.id
     WHERE ${whereClause}
     ORDER BY a.appointment_date DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendSuccess(res, 200, 'Appointments retrieved successfully.', {
    appointments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

/**
 * Get appointment by ID
 */
const getAppointmentById = asyncHandler(async (req, res) => {
  const appointmentId = req.params.id;

  const [rows] = await db.execute(
    `SELECT a.id, a.patient_id, a.doctor_id,
            a.appointment_date, a.reason, a.status,
            a.created_at, a.updated_at,
            p.name AS patient_name, p.email AS patient_email,
            d.name AS doctor_name, d.email AS doctor_email,
            dp.specialization AS doctor_specialization,
            (SELECT COUNT(*) FROM doctor_notes dn
             WHERE dn.appointment_id = a.id) AS notes_count
     FROM appointments a
     INNER JOIN users p ON p.id = a.patient_id
     INNER JOIN users d ON d.id = a.doctor_id
     INNER JOIN doctor_profiles dp ON dp.user_id = d.id
     WHERE a.id = ?`,
    [appointmentId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Appointment not found.');
  }

  const appointment = rows[0];

  if (
    appointment.patient_id !== req.user.id &&
    appointment.doctor_id !== req.user.id
  ) {
    throw new AppError(
      403,
      'You do not have permission to view this appointment.'
    );
  }

  return sendSuccess(res, 200, 'Appointment retrieved successfully.', {
    appointment,
  });
});

/**
 * Update appointment status
 */
const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const appointmentId = req.params.id;
  const { status: newStatus } = req.body;

  const [rows] = await db.execute(
    `SELECT a.id, a.patient_id, a.doctor_id,
            a.appointment_date, a.reason, a.status,
            p.name AS patient_name, p.email AS patient_email,
            d.name AS doctor_name, d.email AS doctor_email
     FROM appointments a
     INNER JOIN users p ON p.id = a.patient_id
     INNER JOIN users d ON d.id = a.doctor_id
     WHERE a.id = ?`,
    [appointmentId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Appointment not found.');
  }

  const appointment = rows[0];

  if (appointment.doctor_id !== req.user.id) {
    throw new AppError(
      403,
      'Only the assigned doctor can update this appointment status.'
    );
  }

  const allowedNext = ALLOWED_TRANSITIONS[appointment.status] || [];

  if (!allowedNext.includes(newStatus)) {
    throw new AppError(
      400,
      `Invalid status transition from ${appointment.status} to ${newStatus}.`
    );
  }

  if (newStatus === 'COMPLETED') {
    const [noteRows] = await db.execute(
      `SELECT COUNT(*) AS count
       FROM doctor_notes
       WHERE appointment_id = ? AND doctor_id = ?`,
      [appointmentId, req.user.id]
    );

    if (Number(noteRows[0].count) === 0) {
      throw new AppError(
        400,
        'Cannot mark appointment as COMPLETED until you have added at least one doctor note.'
      );
    }
  }

  await db.execute(
    'UPDATE appointments SET status = ? WHERE id = ?',
    [newStatus, appointmentId]
  );

  let emailStatus = 'NOT_APPLICABLE';

  if (newStatus === 'ACCEPTED') {
    emailStatus = await sendEmailSafely(
      emailService.sendAppointmentAcceptedNotification,
      {
        patientEmail: appointment.patient_email,
        patientName: appointment.patient_name,
        doctorName: appointment.doctor_name,
        appointmentDate: appointment.appointment_date,
      }
    );
  } else if (newStatus === 'REJECTED') {
    emailStatus = await sendEmailSafely(
      emailService.sendAppointmentRejectedNotification,
      {
        patientEmail: appointment.patient_email,
        patientName: appointment.patient_name,
        doctorName: appointment.doctor_name,
        appointmentDate: appointment.appointment_date,
      }
    );
  }

  return sendSuccess(res, 200, `Appointment status updated to ${newStatus}.`, {
    appointment: {
      id: appointment.id,
      patient_id: appointment.patient_id,
      doctor_id: appointment.doctor_id,
      appointment_date: appointment.appointment_date,
      reason: appointment.reason,
      status: newStatus,
    },
    email_notification: emailStatus,
  });
});

module.exports = {
  createAppointment,
  listAppointments,
  getAppointmentById,
  updateAppointmentStatus,
  ALLOWED_TRANSITIONS,
};
