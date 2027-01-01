"use strict";

const jwt = require("jsonwebtoken");
const { env } = require("../config/env");

// Verify role-scoped JWT cookies before any customer or admin route is served.
function requireAuth(role) {
  return (req, res, next) => {
    const cookieName = role === "admin" ? "firecrust_admin" : "firecrust_user";
    const token = req.cookies[cookieName];

    if (!token) {
      return res.status(401).json({ error: "Please sign in to continue." });
    }

    try {
      const claims = jwt.verify(token, env.jwtSecret, {
        issuer: "firecrust-api",
        audience: role,
      });
      if (claims.role !== role || typeof claims.sub !== "string") {
        return res.status(401).json({ error: "Please sign in to continue." });
      }
      req.auth = { id: claims.sub, role };
      return next();
    } catch (error) {
      return res
        .status(401)
        .json({ error: "Your session has expired. Please sign in again." });
    }
  };
}

module.exports = { requireAuth };
