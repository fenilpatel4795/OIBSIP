"use strict";

// Load local environment variables before any module reads process.env.
require("dotenv").config();

// Centralize runtime configuration so all routes and services use the same values.
const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 4000,
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  mongoUri:
    process.env.MONGODB_URI ||
    "mongodb://127.0.0.1:27017/firecrust?replicaSet=rs0",
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "30m",
  adminEmail: (process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  adminName: process.env.ADMIN_NAME || "Firecrust Operations",
  paymentMode: process.env.PAYMENT_MODE || "mock",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === "true",
  smtpUser: process.env.SMTP_USER || "",
  smtpPassword: process.env.SMTP_PASSWORD || "",
  mailFrom: process.env.MAIL_FROM || "Firecrust <no-reply@example.com>",
  adminAlertEmail:
    process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL || "",
  lowStockCron: process.env.LOW_STOCK_CRON || "*/5 * * * *",
};

// Fail at boot for missing secrets or impossible payment configuration.
function validateEnvironment() {
  if (env.jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }
  if (!["mock", "razorpay"].includes(env.paymentMode)) {
    throw new Error("PAYMENT_MODE must be either 'mock' or 'razorpay'.");
  }
  if (
    env.paymentMode === "razorpay" &&
    (!env.razorpayKeyId || !env.razorpayKeySecret)
  ) {
    throw new Error(
      "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required in Razorpay mode.",
    );
  }
  if (
    env.nodeEnv === "production" &&
    (!env.adminEmail || !env.adminPassword || !env.smtpHost)
  ) {
    throw new Error(
      "Production mode requires ADMIN_EMAIL, ADMIN_PASSWORD, and SMTP_HOST.",
    );
  }
}

module.exports = { env, validateEnvironment };
