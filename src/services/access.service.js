const { pool } = require('../config/db');

/**
 * Checks whether a doctor has at least one ACCEPTED or COMPLETED appointment
 * with the specified patient.
 */
async function doctorCanAccessPatient(doctorId, patientId) {
  const [rows] = await pool.execute(
    `SELECT 1
     FROM appointments
     WHERE doctor_id = ?
       AND patient_id = ?
       AND status IN ('ACCEPTED', 'COMPLETED')
     LIMIT 1`,
    [doctorId, patientId]
  );
  return rows.length > 0;
}

module.exports = { doctorCanAccessPatient };
