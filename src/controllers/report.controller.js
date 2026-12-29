const fs = require('fs');
const { pool } = require('../config/db');
const { doctorCanAccessPatient } = require('../services/access.service');
const { resolveSafeUploadPath } = require('../middleware/upload');
const { reportTitleSchema } = require('../validators/schemas');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, AppError } = require('../utils/apiResponse');

function removeFileQuietly(filePath) {
  if (!filePath) return;
  fs.unlink(filePath, (err) => {
    if (err && err.code !== 'ENOENT') {
      console.warn(`[FILE:DELETE_FAILED] Could not delete ${filePath}: ${err.message}`);
    }
  });
}

/**
 * Upload a Medical Report
 */
const uploadReport = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError(400, 'Please upload a report file using form-data field name "file".');
  }

  const { error, value } = reportTitleSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    removeFileQuietly(req.file.path);
    const details = error.details.map((d) => ({
      field: d.path.join('.'),
      message: d.message.replace(/"/g, ''),
    }));
    throw new AppError(400, 'Validation failed.', details);
  }

  try {
    const [result] = await pool.execute(
      `INSERT INTO medical_reports
         (patient_id, title, original_filename, stored_filename, mime_type, file_size)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        value.title,
        req.file.originalname,
        req.file.filename,
        req.file.mimetype,
        req.file.size,
      ]
    );

    const [rows] = await pool.execute(
      `SELECT id, patient_id, title, original_filename, mime_type, file_size, created_at
       FROM medical_reports
       WHERE id = ?`,
      [result.insertId]
    );

    return sendSuccess(res, 201, 'Medical report uploaded successfully.', {
      report: rows[0],
    });
  } catch (err) {
    removeFileQuietly(req.file.path);
    throw err;
  }
});



/**
 * List My Medical Reports
 */
const listMyReports = asyncHandler(async (req, res) => {
  const [reports] = await pool.execute(
    `SELECT id, patient_id, title, original_filename, mime_type, file_size, created_at
     FROM medical_reports
     WHERE patient_id = ?
     ORDER BY created_at DESC`,
    [req.user.id]
  );

  return sendSuccess(res, 200, 'Medical reports retrieved successfully.', { reports });
});


/**
 * List Patient Reports
 */
const listPatientReports = asyncHandler(async (req, res) => {
  const patientId = req.params.patientId;

  const [patientRows] = await pool.execute(
    "SELECT id FROM users WHERE id = ? AND role = 'PATIENT'",
    [patientId]
  );
  if (patientRows.length === 0) {
    throw new AppError(404, 'Patient not found.');
  }

  const hasAccess = await doctorCanAccessPatient(req.user.id, patientId);
  if (!hasAccess) {
    throw new AppError(
      403,
      'Access denied. You can only view reports for patients with an ACCEPTED or COMPLETED appointment.'
    );
  }

  const [reports] = await pool.execute(
    `SELECT id, patient_id, title, original_filename, mime_type, file_size, created_at
     FROM medical_reports
     WHERE patient_id = ?
     ORDER BY created_at DESC`,
    [patientId]
  );

  return sendSuccess(res, 200, 'Patient medical reports retrieved successfully.', { reports });
});

/**
 * Download a Medical Report
 */
const downloadReport = asyncHandler(async (req, res) => {
  const reportId = req.params.id;

  const [rows] = await pool.execute(
    `SELECT id, patient_id, title, original_filename, stored_filename, mime_type, file_size
     FROM medical_reports
     WHERE id = ?`,
    [reportId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Medical report not found.');
  }

  const report = rows[0];
  if (req.user.role === 'PATIENT') {
    if (report.patient_id !== req.user.id) {
      throw new AppError(403, 'You do not have permission to download this report.');
    }
  } else if (req.user.role === 'DOCTOR') {
    const hasAccess = await doctorCanAccessPatient(req.user.id, report.patient_id);
    if (!hasAccess) {
      throw new AppError(
        403,
        'Access denied. You can only download reports for patients with an ACCEPTED or COMPLETED appointment.'
      );
    }
  }

  const filePath = resolveSafeUploadPath(report.stored_filename);
  if (!fs.existsSync(filePath)) {
    throw new AppError(404, 'Stored report file could not be found on disk.');
  }

  return res.download(filePath, report.original_filename);
});

/**
 * Delete a Medical Report
 */
const deleteReport = asyncHandler(async (req, res) => {
  const reportId = req.params.id;

  const [rows] = await pool.execute(
    'SELECT id, patient_id, stored_filename FROM medical_reports WHERE id = ?',
    [reportId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'Medical report not found.');
  }

  const report = rows[0];
  if (report.patient_id !== req.user.id) {
    throw new AppError(403, 'You can only delete your own medical reports.');
  }

  await pool.execute('DELETE FROM medical_reports WHERE id = ?', [reportId]);

  const filePath = resolveSafeUploadPath(report.stored_filename);
  removeFileQuietly(filePath);

  return sendSuccess(res, 200, 'Medical report deleted successfully.');
});

module.exports = {
  uploadReport,
  listMyReports,
  listPatientReports,
  downloadReport,
  deleteReport,
};
