const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, AppError } = require('../utils/apiResponse');


// Token signing 
function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}


/**
 * Registers a new user (doctor or patient) 
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, specialization } = req.body;

  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length > 0) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const connection = await pool.getConnection();

  let userId;
  try {
    await connection.beginTransaction();

    const [userResult] = await connection.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, role]
    );
    userId = userResult.insertId;

    if (role === 'DOCTOR') {
      await connection.execute(
        'INSERT INTO doctor_profiles (user_id, specialization) VALUES (?, ?)',
        [userId, specialization]
      );
    } else {
      await connection.execute(
        'INSERT INTO patient_profiles (user_id) VALUES (?)',
        [userId]
      );
    }

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const user = {
    id: userId,
    name,
    email,
    role,
    ...(role === 'DOCTOR' ? { specialization } : {}),
  };

  const token = signToken(user);
  return sendSuccess(res, 201, 'User registered successfully.', { token, user });
});


/**
 * Login
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.password_hash, u.role, d.specialization
     FROM users u
     LEFT JOIN doctor_profiles d ON d.user_id = u.id
     WHERE u.email = ?`,
    [email]
  );

  if (rows.length === 0) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const record = rows[0];
  const isValid = await bcrypt.compare(password, record.password_hash);
  if (!isValid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const user = {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    ...(record.role === 'DOCTOR' ? { specialization: record.specialization } : {}),
  };

  const token = signToken(user);
  return sendSuccess(res, 200, 'Login successful.', { token, user });
});


/**
 * Profile Information
 */
const getMe = asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role, u.created_at,
            d.specialization,
            p.date_of_birth, p.blood_group, p.allergies
     FROM users u
     LEFT JOIN doctor_profiles d ON d.user_id = u.id
     LEFT JOIN patient_profiles p ON p.user_id = u.id
     WHERE u.id = ?`,
    [req.user.id]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'User not found.');
  }

  const row = rows[0];
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };

  if (row.role === 'DOCTOR') {
    user.specialization = row.specialization;
  } else {
    user.date_of_birth = row.date_of_birth;
    user.blood_group = row.blood_group;
    user.allergies = row.allergies;
  }

  return sendSuccess(res, 200, 'Authenticated user retrieved.', { user });
});

module.exports = { register, login, getMe };
