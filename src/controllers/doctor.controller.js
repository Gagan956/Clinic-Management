const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');


/**
 * Search for doctors based on specialization 
 */
const searchDoctors = asyncHandler(async (req, res) => {
  const { specialization, page, limit } = req.query;
  const offset = (page - 1) * limit;

  const conditions = ["u.role = 'DOCTOR'"];
  const params = [];

  if (specialization) {
    conditions.push('d.specialization LIKE ?');
    params.push(`%${specialization}%`);
  }

  const whereClause = conditions.join(' AND ');

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM users u
     INNER JOIN doctor_profiles d ON d.user_id = u.id
     WHERE ${whereClause}`,
    params
  );
  const total = countRows[0].total;

  // MySQL 8 prepared statements work cleanly with integer LIMIT/OFFSET via query()
  const [doctors] = await pool.query(
    `SELECT u.id, u.name, u.email, d.specialization, u.created_at
     FROM users u
     INNER JOIN doctor_profiles d ON d.user_id = u.id
     WHERE ${whereClause}
     ORDER BY u.name ASC
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  return sendSuccess(res, 200, 'Doctors retrieved successfully.', {
    doctors,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

module.exports = { searchDoctors };
