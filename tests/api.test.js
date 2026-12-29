process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

const env = require('../src/config/env');
const { pool } = require('../src/config/db');
const emailService = require('../src/services/email.service');
const app = require('../src/app');

function makeToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, env.jwt.secret, {
    expiresIn: '1h',
  });
}

async function request(server, method, path, { token, body, headers = {} } = {}) {
  const port = server.address().port;
  const finalHeaders = { ...headers };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  let payload;
  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  } else {
    payload = body;
  }

  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: finalHeaders,
    body: payload,
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON response
  }
  return { status: res.status, json, text, headers: res.headers };
}

describe('Clinic Management API', () => {
  let server;
  let originalExecute;
  let originalQuery;
  let originalSendAccepted;
  let originalSendRejected;
  let originalSendNew;

  let executeImpl;
  let queryImpl;

  const patientToken = makeToken({ id: 10, email: 'patient@test.local', role: 'PATIENT' });
  const doctorToken = makeToken({ id: 20, email: 'doctor@test.local', role: 'DOCTOR' });
  const otherDoctorToken = makeToken({ id: 21, email: 'other@test.local', role: 'DOCTOR' });

  before(async () => {
    originalExecute = pool.execute.bind(pool);
    originalQuery = pool.query.bind(pool);
    originalSendAccepted = emailService.sendAppointmentAcceptedNotification;
    originalSendRejected = emailService.sendAppointmentRejectedNotification;
    originalSendNew = emailService.sendNewAppointmentNotification;

    pool.execute = (...args) => executeImpl(...args);
    pool.query = (...args) => queryImpl(...args);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  after(async () => {
    pool.execute = originalExecute;
    pool.query = originalQuery;
    emailService.sendAppointmentAcceptedNotification = originalSendAccepted;
    emailService.sendAppointmentRejectedNotification = originalSendRejected;
    emailService.sendNewAppointmentNotification = originalSendNew;

    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    executeImpl = async () => [[]];
    queryImpl = async () => [[]];
    emailService.sendAppointmentAcceptedNotification = async () => ({ sent: true });
    emailService.sendAppointmentRejectedNotification = async () => ({ sent: true });
    emailService.sendNewAppointmentNotification = async () => ({ sent: true });
  });

  it('GET /health returns 200', async () => {
    const res = await request(server, 'GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.success, true);
  });

  it('POST /api/auth/register rejects DOCTOR without specialization', async () => {
    const res = await request(server, 'POST', '/api/auth/register', {
      body: {
        name: 'Dr. Missing Spec',
        email: 'doc@test.local',
        password: 'Password123!',
        role: 'DOCTOR',
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.success, false);
  });

  it('POST /api/auth/register rejects PATIENT with specialization', async () => {
    const res = await request(server, 'POST', '/api/auth/register', {
      body: {
        name: 'Pat Spec',
        email: 'pat@test.local',
        password: 'Password123!',
        role: 'PATIENT',
        specialization: 'Cardiology',
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.success, false);
  });

  it('GET /api/patients/me rejects unauthenticated requests', async () => {
    const res = await request(server, 'GET', '/api/patients/me');
    assert.equal(res.status, 401);
  });

  it('GET /api/patients/:patientId denies doctor without ACCEPTED/COMPLETED appointment', async () => {
    executeImpl = async (sql) => {
      if (sql.includes('FROM users u') && sql.includes("role = 'PATIENT'")) {
        return [[{ id: 10, name: 'Test Patient', email: 'patient@test.local', role: 'PATIENT' }]];
      }
      if (sql.includes('FROM appointments')) {
        return [[]];
      }
      return [[]];
    };

    const res = await request(server, 'GET', '/api/patients/10', { token: doctorToken });
    assert.equal(res.status, 403);
    assert.match(res.json.message, /ACCEPTED or COMPLETED/);
  });

  it('GET /api/patients/:patientId allows doctor with ACCEPTED appointment', async () => {
    executeImpl = async (sql) => {
      if (sql.includes('FROM users u') && sql.includes("role = 'PATIENT'")) {
        return [[{
          id: 10,
          name: 'Test Patient',
          email: 'patient@test.local',
          role: 'PATIENT',
          date_of_birth: '1995-04-12',
          blood_group: 'O+',
          allergies: 'Penicillin',
        }]];
      }
      if (sql.includes('FROM appointments')) {
        return [[{ 1: 1 }]];
      }
      return [[]];
    };

    const res = await request(server, 'GET', '/api/patients/10', { token: doctorToken });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.profile.blood_group, 'O+');
  });

  it('PATCH /api/appointments/:id/status forbids patients from changing statuses', async () => {
    const res = await request(server, 'PATCH', '/api/appointments/5/status', {
      token: patientToken,
      body: { status: 'ACCEPTED' },
    });
    assert.equal(res.status, 403);
  });

  it('PATCH /api/appointments/:id/status forbids unassigned doctor', async () => {
    executeImpl = async () => [[{
      id: 5,
      patient_id: 10,
      doctor_id: 20,
      status: 'REQUESTED',
      patient_name: 'Pat',
      patient_email: 'pat@test.local',
      doctor_name: 'Doc',
      doctor_email: 'doc@test.local',
      appointment_date: '2027-01-15T10:00:00.000Z',
    }]];

    const res = await request(server, 'PATCH', '/api/appointments/5/status', {
      token: otherDoctorToken,
      body: { status: 'ACCEPTED' },
    });
    assert.equal(res.status, 403);
  });

  it('PATCH /api/appointments/:id/status blocks COMPLETED without doctor notes', async () => {
    executeImpl = async (sql) => {
      if (sql.includes('FROM appointments a')) {
        return [[{
          id: 5,
          patient_id: 10,
          doctor_id: 20,
          status: 'ACCEPTED',
          patient_name: 'Pat',
          patient_email: 'pat@test.local',
          doctor_name: 'Doc',
          doctor_email: 'doc@test.local',
          appointment_date: '2027-01-15T10:00:00.000Z',
        }]];
      }
      if (sql.includes('FROM doctor_notes')) {
        return [[{ count: 0 }]];
      }
      return [[]];
    };

    const res = await request(server, 'PATCH', '/api/appointments/5/status', {
      token: doctorToken,
      body: { status: 'COMPLETED' },
    });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /doctor note/i);
  });

  it('PATCH /api/appointments/:id/status succeeds even if email notification fails', async () => {
    emailService.sendAppointmentAcceptedNotification = async () => ({
      sent: false,
      error: 'SMTP unreachable',
    });

    let updatedStatus = null;
    executeImpl = async (sql, params) => {
      if (sql.includes('FROM appointments a')) {
        return [[{
          id: 5,
          patient_id: 10,
          doctor_id: 20,
          status: 'REQUESTED',
          patient_name: 'Pat',
          patient_email: 'pat@test.local',
          doctor_name: 'Doc',
          doctor_email: 'doc@test.local',
          appointment_date: '2027-01-15T10:00:00.000Z',
        }]];
      }
      if (sql.startsWith('UPDATE appointments SET status')) {
        updatedStatus = params[0];
        return [{ affectedRows: 1 }];
      }
      return [[]];
    };

    const res = await request(server, 'PATCH', '/api/appointments/5/status', {
      token: doctorToken,
      body: { status: 'ACCEPTED' },
    });
    assert.equal(res.status, 200);
    assert.equal(updatedStatus, 'ACCEPTED');
    assert.equal(res.json.data.appointment.status, 'ACCEPTED');
    assert.equal(res.json.data.email_notification, 'QUEUED_OR_SKIPPED');
  });

  it('POST /api/appointments/:appointmentId/notes forbids patients from adding notes', async () => {
    const res = await request(server, 'POST', '/api/appointments/5/notes', {
      token: patientToken,
      body: { note: 'Unauthorized note' },
    });
    assert.equal(res.status, 403);
  });

  it('POST /api/reports rejects unsupported file types (.txt)', async () => {
    const form = new FormData();
    form.append('title', 'Invalid Report');
    form.append('file', new Blob(['hello world'], { type: 'text/plain' }), 'notes.txt');

    const res = await request(server, 'POST', '/api/reports', {
      token: patientToken,
      body: form,
    });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /PDF, JPG\/JPEG, and PNG/);
  });

  it('GET /api/doctors searches doctors by specialization', async () => {
    executeImpl = async (sql) => {
      if (sql.includes('COUNT(*)')) {
        return [[{ total: 1 }]];
      }
      return [[]];
    };
    queryImpl = async () => [[{
      id: 20,
      name: 'Dr. Asha Verma',
      email: 'doctor@test.local',
      specialization: 'Cardiology',
    }]];

    const res = await request(server, 'GET', '/api/doctors?specialization=Cardio', {
      token: patientToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.doctors.length, 1);
    assert.equal(res.json.data.doctors[0].specialization, 'Cardiology');
  });

  it('GET /api-docs serves Swagger UI HTML', async () => {
    const res = await request(server, 'GET', '/api-docs/');
    assert.equal(res.status, 200);
    assert.match(res.text, /swagger/i);
  });
});
