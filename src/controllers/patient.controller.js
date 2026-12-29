const { pool } = require('../config/db');
const { doctorCanAccessPatient } = require('../services/access.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, AppError } = require('../utils/apiResponse');

function formatDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}


/**
 * Patient Profile Management
 */
const getMyProfile = asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role,
            p.date_of_birth, p.blood_group, p.allergies, p.updated_at
     FROM users u
     LEFT JOIN patient_profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'PATIENT'`,
    [req.user.id]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Patient profile not found.');
  }

  const profile = {
    ...rows[0],
    date_of_birth: formatDateOnly(rows[0].date_of_birth),
  };

  return sendSuccess(res, 200, 'Patient profile retrieved successfully.', { profile });
});


/**
 * Update Patient Profile
 */
const updateMyProfile = asyncHandler(async (req, res) => {
  const { date_of_birth, blood_group, allergies } = req.body;

  const updates = [];
  const params = [];

  if (date_of_birth !== undefined) {
    updates.push('date_of_birth = ?');
    params.push(formatDateOnly(date_of_birth));
  }
  if (blood_group !== undefined) {
    updates.push('blood_group = ?');
    params.push(blood_group);
  }
  if (allergies !== undefined) {
    updates.push('allergies = ?');
    params.push(allergies === '' ? null : allergies);
  }

  await pool.execute(
    'INSERT IGNORE INTO patient_profiles (user_id) VALUES (?)',
    [req.user.id]
  );

  if (updates.length > 0) {
    await pool.execute(
      `UPDATE patient_profiles SET ${updates.join(', ')} WHERE user_id = ?`,
      [...params, req.user.id]
    );
  }

  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role,
            p.date_of_birth, p.blood_group, p.allergies, p.updated_at
     FROM users u
     INNER JOIN patient_profiles p ON p.user_id = u.id
     WHERE u.id = ?`,
    [req.user.id]
  );

  const profile = {
    ...rows[0],
    date_of_birth: formatDateOnly(rows[0].date_of_birth),
  };

  return sendSuccess(res, 200, 'Patient profile updated successfully.', { profile });
});


/**
 * Get Patient Profile by ID
 */
const getPatientProfileById = asyncHandler(async (req, res) => {
  const patientId = req.params.patientId;

  const [patientRows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role,
            p.date_of_birth, p.blood_group, p.allergies, p.updated_at
     FROM users u
     LEFT JOIN patient_profiles p ON p.user_id = u.id
     WHERE u.id = ? AND u.role = 'PATIENT'`,
    [patientId]
  );

  if (patientRows.length === 0) {
    throw new AppError(404, 'Patient not found.');
  }

  const hasAccess = await doctorCanAccessPatient(req.user.id, patientId);
  if (!hasAccess) {
    throw new AppError(
      403,
      'Access denied. You can only view a patient profile if you have an ACCEPTED or COMPLETED appointment with them.'
    );
  }

  const profile = {
    ...patientRows[0],
    date_of_birth: formatDateOnly(patientRows[0].date_of_birth),
  };

  return sendSuccess(res, 200, 'Patient profile retrieved successfully.', { profile });
});

module.exports = { getMyProfile, updateMyProfile, getPatientProfileById };
