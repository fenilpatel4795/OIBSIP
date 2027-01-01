"use strict";

const nodemailer = require("nodemailer");
const { env } = require("../config/env");

// Create the SMTP transport only when mail settings are present.
const transporter = env.smtpHost
  ? nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: env.smtpUser
        ? { user: env.smtpUser, pass: env.smtpPassword }
        : undefined,
    })
  : null;

// Deliver email in configured environments or print one-time development links.
async function sendEmail({ to, subject, text, html }) {
  if (transporter) {
    await transporter.sendMail({ from: env.mailFrom, to, subject, text, html });
    return;
  }

  if (env.nodeEnv === "production") {
    throw new Error(
      "Email delivery is not configured. Set SMTP_HOST and MAIL_FROM.",
    );
  }

  console.info(`[development email] To: ${to}\nSubject: ${subject}\n${text}`);
}

function sendVerificationEmail(email, url) {
  return sendEmail({
    to: email,
    subject: "Verify your Firecrust email",
    text: `Welcome to Firecrust. Verify your email within 24 hours: ${url}`,
    html: `<p>Welcome to Firecrust.</p><p><a href="${url}">Verify your email</a> within 24 hours to start ordering.</p>`,
  });
}

function sendPasswordResetEmail(email, url) {
  return sendEmail({
    to: email,
    subject: "Reset your Firecrust password",
    text: `Use this one-time link within 30 minutes to reset your password: ${url}`,
    html: `<p>Use this one-time link within 30 minutes: <a href="${url}">Reset your password</a>.</p>`,
  });
}

function sendLowStockEmail(items) {
  const itemLines = items.map(
    (item) =>
      `${item.label}: ${item.quantity} remaining (alert threshold ${item.lowStockThreshold})`,
  );
  return sendEmail({
    to: env.adminAlertEmail,
    subject: "Firecrust low-stock notification",
    text: `The following inventory items are running low:\n${itemLines.join("\n")}`,
    html: `<p>The following inventory items are running low:</p><ul>${items.map((item) => `<li>${item.label}: ${item.quantity} remaining (threshold ${item.lowStockThreshold})</li>`).join("")}</ul>`,
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendLowStockEmail,
};
