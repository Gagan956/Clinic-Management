
const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const smtpHost = process.env.SMTP_HOST;

  if (!smtpHost) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: smtpHost,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined,
  });

  return transporter;
}

function formatDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

async function sendEmail({ to, subject, text, html }) {
  try {
    const client = getTransporter();

    if (!client) {
      console.info(
        `[EMAIL:CONSOLE_FALLBACK] To: ${to} | Subject: ${subject}\n${text}`
      );

      return { sent: false, fallback: true };
    }

    const info = await client.sendMail({
      from:
        process.env.SMTP_FROM ||
        process.env.SMTP_USER ||
        'Clinic Management <no-reply@clinic.local>',
      to,
      subject,
      text,
      html,
    });

    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn(
      `[EMAIL:FAILED] Could not send email to ${to} (${subject}): ${err.message}`
    );

    return { sent: false, error: err.message };
  }
}

async function sendNewAppointmentNotification({
  doctorEmail,
  doctorName,
  patientName,
  appointmentDate,
  reason,
}) {
  const formattedDate = formatDate(appointmentDate);

  return sendEmail({
    to: doctorEmail,
    subject: `New Appointment Request from ${patientName}`,
    text: `Hello Dr. ${doctorName},

You have a new appointment request from ${patientName}.

Date: ${formattedDate}
Reason: ${reason}

Please log in to accept or reject this request.`,
    html: `<p>Hello Dr. ${doctorName},</p>
      <p>You have a new appointment request from <strong>${patientName}</strong>.</p>
      <ul>
        <li><strong>Date:</strong> ${formattedDate}</li>
        <li><strong>Reason:</strong> ${reason}</li>
      </ul>
      <p>Please log in to accept or reject this request.</p>`,
  });
}

async function sendAppointmentAcceptedNotification({
  patientEmail,
  patientName,
  doctorName,
  appointmentDate,
}) {
  const formattedDate = formatDate(appointmentDate);

  return sendEmail({
    to: patientEmail,
    subject: `Appointment Accepted with Dr. ${doctorName}`,
    text: `Hello ${patientName},

Your appointment request with Dr. ${doctorName} scheduled for ${formattedDate} has been ACCEPTED.

Thank you.`,
    html: `<p>Hello ${patientName},</p>
      <p>Your appointment request with <strong>Dr. ${doctorName}</strong>
      scheduled for <strong>${formattedDate}</strong> has been
      <strong>ACCEPTED</strong>.</p>
      <p>Thank you.</p>`,
  });
}

async function sendAppointmentRejectedNotification({
  patientEmail,
  patientName,
  doctorName,
  appointmentDate,
}) {
  const formattedDate = formatDate(appointmentDate);

  return sendEmail({
    to: patientEmail,
    subject: `Appointment Rejected by Dr. ${doctorName}`,
    text: `Hello ${patientName},

Unfortunately, your appointment request with Dr. ${doctorName} scheduled for ${formattedDate} has been REJECTED.

You may request another appointment time or choose another doctor.`,
    html: `<p>Hello ${patientName},</p>
      <p>Unfortunately, your appointment request with
      <strong>Dr. ${doctorName}</strong> scheduled for
      <strong>${formattedDate}</strong> has been <strong>REJECTED</strong>.</p>
      <p>You may request another appointment time or choose another doctor.</p>`,
  });
}

module.exports = {
  sendEmail,
  sendNewAppointmentNotification,
  sendAppointmentAcceptedNotification,
  sendAppointmentRejectedNotification,
};
