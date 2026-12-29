const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, AppError } = require('../utils/apiResponse');


/**
 * Add a Note to an appointment by the assigned doctor
 */
const addNote = asyncHandler(async (req, res) => {
  const appointmentId = req.params.appointmentId;
  const { note } = req.body;

  const [appointmentRows] = await pool.execute(
    'SELECT id, patient_id, doctor_id, status FROM appointments WHERE id = ?',
    [appointmentId]
  );

  if (appointmentRows.length === 0) {
    throw new AppError(404, 'Appointment not found.');
  }

  const appointment = appointmentRows[0];
  if (appointment.doctor_id !== req.user.id) {
    throw new AppError(403, 'Only the assigned doctor can add notes to this appointment.');
  }

  if (!['ACCEPTED', 'COMPLETED'].includes(appointment.status)) {
    throw new AppError(
      400,
      `Notes can only be added to ACCEPTED or COMPLETED appointments. Current status: ${appointment.status}.`
    );
  }

  const [result] = await pool.execute(
    'INSERT INTO doctor_notes (appointment_id, doctor_id, note) VALUES (?, ?, ?)',
    [appointmentId, req.user.id, note]
  );

  const [createdRows] = await pool.execute(
    `SELECT dn.id, dn.appointment_id, dn.doctor_id, d.name AS doctor_name,
            dn.note, dn.created_at, dn.updated_at
     FROM doctor_notes dn
     INNER JOIN users d ON d.id = dn.doctor_id
     WHERE dn.id = ?`,
    [result.insertId]
  );

  return sendSuccess(res, 201, 'Doctor note added successfully.', { note: createdRows[0] });
});


/**
 * List notes for an appointment
 */
const listNotes = asyncHandler(async (req, res) => {
  const appointmentId = req.params.appointmentId;

  const [appointmentRows] = await pool.execute(
    'SELECT id, patient_id, doctor_id, status FROM appointments WHERE id = ?',
    [appointmentId]
  );

  if (appointmentRows.length === 0) {
    throw new AppError(404, 'Appointment not found.');
  }

  const appointment = appointmentRows[0];
  const isPatientOwner = req.user.role === 'PATIENT' && appointment.patient_id === req.user.id;
  const isAssignedDoctor = req.user.role === 'DOCTOR' && appointment.doctor_id === req.user.id;

  if (!isPatientOwner && !isAssignedDoctor) {
    throw new AppError(403, 'You do not have permission to view notes for this appointment.');
  }

  const [notes] = await pool.execute(
    `SELECT dn.id, dn.appointment_id, dn.doctor_id, d.name AS doctor_name,
            dn.note, dn.created_at, dn.updated_at
     FROM doctor_notes dn
     INNER JOIN users d ON d.id = dn.doctor_id
     WHERE dn.appointment_id = ?
     ORDER BY dn.created_at ASC`,
    [appointmentId]
  );

  return sendSuccess(res, 200, 'Doctor notes retrieved successfully.', { notes });
});

module.exports = { addNote, listNotes };
