"use strict";

require("./config/env");
const bcrypt = require("bcryptjs");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const mongoose = require("mongoose");
const { env, validateEnvironment } = require("./config/env");
const Admin = require("./models/Admin");
const apiRoutes = require("./routes");
const { initializeInventory } = require("./services/inventory");
const { startLowStockJob } = require("./services/lowStockJob");

const app = express();

// Secure the API defaults while allowing only the configured credentialed frontend.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "img-src": ["'self'", "data:", "https://images.unsplash.com"],
        "script-src": ["'self'", "https://checkout.razorpay.com"],
        "frame-src": [
          "'self'",
          "https://api.razorpay.com",
          "https://checkout.razorpay.com",
        ],
      },
    },
  }),
);
app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
app.use("/api", apiRoutes);

// Return JSON for unknown API paths instead of Express's default HTML error page.
app.use("/api", (req, res) =>
  res.status(404).json({ error: "API route not found." }),
);

// Convert expected API and validation errors into clear, consistent responses.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 11000) {
    return res
      .status(409)
      .json({ error: "An account with that email already exists." });
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res
      .status(400)
      .json({ error: "The request contains invalid data." });
  }
  const status = Number.isInteger(error.statusCode)
    ? error.statusCode
    : Number.isInteger(error.status)
      ? error.status
      : 500;
  if (status >= 500) console.error("API request failed:", error);
  return res
    .status(status)
    .json({
      error:
        error.type === "entity.parse.failed"
          ? "Request body must be valid JSON."
          : status >= 500
            ? "Something went wrong. Please try again."
            : error.message,
    });
});

// Connect dependencies, provision the separately configured administrator, then listen.
async function start() {
  validateEnvironment();
  await mongoose.connect(env.mongoUri);
  await initializeInventory();
  if (env.adminEmail && env.adminPassword) {
    await Admin.updateOne(
      { email: env.adminEmail },
      {
        $setOnInsert: {
          name: env.adminName,
          email: env.adminEmail,
          passwordHash: await bcrypt.hash(env.adminPassword, 12),
        },
      },
      { upsert: true },
    );
  } else if (env.nodeEnv === "development") {
    console.warn(
      "ADMIN_EMAIL and ADMIN_PASSWORD are unset; administrator login is disabled.",
    );
  }
  startLowStockJob();
  app.listen(env.port, () =>
    console.info(`Firecrust API listening on http://localhost:${env.port}`),
  );
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Firecrust API could not start:", error);
    process.exitCode = 1;
  });
}

module.exports = { app, start };
