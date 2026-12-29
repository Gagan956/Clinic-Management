const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  if (!env.smtp.host) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user
      ? {
          user: env.smtp.user,
          pass: env.smtp.pass,
        }
      : undefined,
  });

  return transporter;
}

function formatDate(value) {
  return new Date(value).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

/**
 * Sends an email without throwing on failure so appointment creation/updates
 * are never rolled back due to email errors.
 */
async function sendEmail({ to, subject, text, html }) {
  try {
    const client = getTransporter();
    if (!client) {
      console.info(`[EMAIL:CONSOLE_FALLBACK] To: ${to} | Subject: ${subject}\n${text}`);
      return { sent: false, fallback: true };
    }

    const info = await client.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[EMAIL:FAILED] Could not send email to ${to} (${subject}): ${err.message}`);
    return { sent: false, error: err.message };
  }
}

async function sendNewAppointmentNotification({ doctorEmail, doctorName, patientName, appointmentDate, reason }) {
  const formattedDate = formatDate(appointmentDate);
  return sendEmail({
    to: doctorEmail,
    subject: `New Appointment Request from ${patientName}`,
    text: `Hello Dr. ${doctorName},\n\nYou have a new appointment request from ${patientName}.\n\nDate: ${formattedDate}\nReason: ${reason}\n\nPlease log in to accept or reject this request.`,
    html: `<p>Hello Dr. ${doctorName},</p><p>You have a new appointment request from <strong>${patientName}</strong>.</p><ul><li><strong>Date:</strong> ${formattedDate}</li><li><strong>Reason:</strong> ${reason}</li></ul><p>Please log in to accept or reject this request.</p>`,
  });
}

async function sendAppointmentAcceptedNotification({ patientEmail, patientName, doctorName, appointmentDate }) {
  const formattedDate = formatDate(appointmentDate);
  return sendEmail({
    to: patientEmail,
    subject: `Appointment Accepted with Dr. ${doctorName}`,
    text: `Hello ${patientName},\n\nYour appointment request with Dr. ${doctorName} scheduled for ${formattedDate} has been ACCEPTED.\n\nThank you.`,
    html: `<p>Hello ${patientName},</p><p>Your appointment request with <strong>Dr. ${doctorName}</strong> scheduled for <strong>${formattedDate}</strong> has been <strong>ACCEPTED</strong>.</p><p>Thank you.</p>`,
  });
}

async function sendAppointmentRejectedNotification({ patientEmail, patientName, doctorName, appointmentDate }) {
  const formattedDate = formatDate(appointmentDate);
  return sendEmail({
    to: patientEmail,
    subject: `Appointment Rejected by Dr. ${doctorName}`,
    text: `Hello ${patientName},\n\nUnfortunately, your appointment request with Dr. ${doctorName} scheduled for ${formattedDate} has been REJECTED.\n\nYou may request another appointment time or choose another doctor.`,
    html: `<p>Hello ${patientName},</p><p>Unfortunately, your appointment request with <strong>Dr. ${doctorName}</strong> scheduled for <strong>${formattedDate}</strong> has been <strong>REJECTED</strong>.</p><p>You may request another appointment time or choose another doctor.</p>`,
  });
}

module.exports = {
  sendEmail,
  sendNewAppointmentNotification,
  sendAppointmentAcceptedNotification,
  sendAppointmentRejectedNotification,
};
