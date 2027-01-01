"use strict";

const crypto = require("node:crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Razorpay = require("razorpay");
const { rateLimit } = require("express-rate-limit");
const { env } = require("./config/env");
const {
  pizzas,
  bases,
  sauces,
  cheeses,
  toppings,
  beverages,
  combos,
  sizes,
} = require("./config/catalog");
const { requireAuth } = require("./middleware/auth");
const User = require("./models/User");
const Admin = require("./models/Admin");
const InventoryItem = require("./models/InventoryItem");
const Order = require("./models/Order");
const { consumeInventory } = require("./services/inventory");
const { priceOrderLines } = require("./services/pricing");
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
} = require("./services/email");

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const razorpay =
  env.paymentMode === "razorpay"
    ? new Razorpay({
        key_id: env.razorpayKeyId,
        key_secret: env.razorpayKeySecret,
      })
    : null;

function asyncRoute(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    maxAge: 30 * 60 * 1000,
    path: "/",
  };
}

function setSessionCookie(res, role, subject) {
  const token = jwt.sign({ role }, env.jwtSecret, {
    subject: subject.toString(),
    issuer: "firecrust-api",
    audience: role,
    expiresIn: env.jwtExpiresIn,
  });
  res.cookie(
    role === "admin" ? "firecrust_admin" : "firecrust_user",
    token,
    cookieOptions(),
  );
}

function clearSessionCookies(res) {
  for (const name of ["firecrust_user", "firecrust_admin"]) {
    res.clearCookie(name, {
      httpOnly: true,
      secure: env.nodeEnv === "production",
      sameSite: "lax",
      path: "/",
    });
  }
}

function createToken() {
  const token = crypto.randomBytes(32).toString("hex");
  return {
    token,
    hash: crypto.createHash("sha256").update(token).digest("hex"),
  };
}

function appError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
  };
}

function orderNumber() {
  return `FC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

function paymentSignatureMatches(orderId, paymentId, signature, secret) {
  if (typeof signature !== "string" || typeof paymentId !== "string") {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return (
    received.length === expected.length &&
    crypto.timingSafeEqual(received, expected)
  );
}

// Public catalog and health endpoints provide only trusted server-side menu data.
router.get("/health", (req, res) => res.json({ status: "ok" }));
router.get("/menu", (req, res) =>
  res.json({
    pizzas,
    bases,
    sauces,
    cheeses,
    toppings,
    beverages,
    combos,
    sizes,
    paymentMode: env.paymentMode,
    razorpayKeyId: env.paymentMode === "razorpay" ? env.razorpayKeyId : null,
  }),
);

// Customer accounts are separate from administrator access and never accept a role field.
router.post(
  "/auth/register",
  authLimiter,
  asyncRoute(async (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    if (
      !name ||
      name.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      !/\d/.test(password)
    ) {
      throw appError(
        "Enter a valid name and email. Passwords need at least 8 characters and one number.",
        400,
      );
    }
    if (await User.exists({ email })) {
      throw appError("An account with that email already exists.", 409);
    }
    const verification = createToken();
    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      emailVerificationTokenHash: verification.hash,
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    const url = `${env.frontendUrl}/?verify=${encodeURIComponent(verification.token)}`;
    await sendVerificationEmail(email, url);
    res
      .status(201)
      .json({
        message: "Account created. Check your email for a verification link.",
      });
  }),
);

router.post(
  "/auth/verify-email",
  authLimiter,
  asyncRoute(async (req, res) => {
    const token = typeof req.body.token === "string" ? req.body.token : "";
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      throw appError(
        "This verification link is invalid or expired. Request a new account link.",
        400,
      );
    }
    user.emailVerifiedAt = new Date();
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpiresAt = null;
    await user.save();
    res.json({ message: "Email verified. You can now sign in." });
  }),
);

router.post(
  "/auth/login",
  authLimiter,
  asyncRoute(async (req, res) => {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw appError("Email or password is incorrect.", 401);
    }
    if (!user.emailVerifiedAt) {
      throw appError("Please verify your email before signing in.", 403);
    }
    setSessionCookie(res, "user", user._id);
    res.json({ user: safeUser(user) });
  }),
);

router.post(
  "/auth/admin-login",
  authLimiter,
  asyncRoute(async (req, res) => {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const admin = await Admin.findOne({ email }).select("+passwordHash");
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      throw appError("Email or password is incorrect.", 401);
    }
    setSessionCookie(res, "admin", admin._id);
    res.json({
      user: { id: admin._id, name: admin.name, email: admin.email },
      role: "admin",
    });
  }),
);

router.post(
  "/auth/forgot-password",
  authLimiter,
  asyncRoute(async (req, res) => {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const user = await User.findOne({ email });
    if (user) {
      const reset = createToken();
      user.passwordResetTokenHash = reset.hash;
      user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
      await sendPasswordResetEmail(
        email,
        `${env.frontendUrl}/?reset=${encodeURIComponent(reset.token)}`,
      );
    }
    res.json({
      message:
        "If an account matches that email, a password reset link has been sent.",
    });
  }),
);

router.post(
  "/auth/reset-password",
  authLimiter,
  asyncRoute(async (req, res) => {
    const token = typeof req.body.token === "string" ? req.body.token : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    if (password.length < 8 || !/\d/.test(password)) {
      throw appError(
        "Choose a password with at least 8 characters and one number.",
        400,
      );
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    });
    if (!user) {
      throw appError("This password reset link is invalid or expired.", 400);
    }
    user.passwordHash = await bcrypt.hash(password, 12);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    res.json({ message: "Password updated. You can sign in now." });
  }),
);

router.get(
  "/auth/me",
  asyncRoute(async (req, res) => {
    for (const [role, cookieName, Model] of [
      ["user", "firecrust_user", User],
      ["admin", "firecrust_admin", Admin],
    ]) {
      const token = req.cookies[cookieName];
      if (!token) continue;
      try {
        const claims = jwt.verify(token, env.jwtSecret, {
          issuer: "firecrust-api",
          audience: role,
        });
        if (claims.role !== role) continue;
        const account = await Model.findById(claims.sub);
        if (account) {
          return res.json({
            role,
            user:
              role === "user"
                ? safeUser(account)
                : { id: account._id, name: account.name, email: account.email },
          });
        }
      } catch {
        continue;
      }
    }
    res.json({ role: null, user: null });
  }),
);

router.post("/auth/logout", (req, res) => {
  clearSessionCookies(res);
  res.json({ message: "Signed out." });
});

// Customer order creation validates every menu option and calculates all prices on the server.
router.post(
  "/orders",
  requireAuth("user"),
  asyncRoute(async (req, res) => {
    const priced = priceOrderLines(req.body.lines);
    const stock = await InventoryItem.find({
      key: { $in: Object.keys(priced.stockRequirements) },
    }).lean();
    const availableByKey = new Map(
      stock.map((item) => [item.key, item.quantity]),
    );
    for (const [key, quantity] of Object.entries(priced.stockRequirements)) {
      if (quantity > (availableByKey.get(key) || 0)) {
        throw appError(
          `Sorry, there is not enough ${key} in stock for this order.`,
          409,
        );
      }
    }
    const order = await Order.create({
      orderNumber: orderNumber(),
      user: req.auth.id,
      ...priced,
      paymentMode: env.paymentMode,
      status: "awaiting_payment",
    });
    if (env.paymentMode === "mock") {
      return res
        .status(201)
        .json({ order: serializeOrder(order), paymentMode: "mock" });
    }
    const paymentOrder = await razorpay.orders.create({
      amount: order.amountPaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: { orderId: order._id.toString() },
    });
    order.razorpayOrderId = paymentOrder.id;
    await order.save();
    return res.status(201).json({
      order: serializeOrder(order),
      paymentMode: "razorpay",
      razorpay: {
        id: paymentOrder.id,
        amount: paymentOrder.amount,
        currency: paymentOrder.currency,
        keyId: env.razorpayKeyId,
      },
    });
  }),
);

function serializeOrder(order) {
  return {
    id: order._id,
    orderNumber: order.orderNumber,
    lines: order.lines,
    subtotalPaise: order.subtotalPaise,
    discountPaise: order.discountPaise,
    amountPaise: order.amountPaise,
    paymentStatus: order.paymentStatus,
    status: order.status,
    statusHistory: order.statusHistory,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
  };
}

async function completePayment(order, session) {
  if (order.paymentStatus === "paid") return order;
  await consumeInventory(Object.fromEntries(order.stockRequirements), session);
  order.paymentStatus = "paid";
  order.status = "received";
  order.paidAt = new Date();
  order.statusHistory.push({ status: "received", changedAt: order.paidAt });
  await order.save({ session });
  return order;
}

router.post(
  "/orders/:id/confirm-payment",
  requireAuth("user"),
  asyncRoute(async (req, res) => {
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.auth.id,
    });
    if (!order) throw appError("Order not found.", 404);
    if (order.paymentStatus === "paid")
      return res.json({ order: serializeOrder(order) });

    if (env.paymentMode === "mock") {
      if (req.body.success !== true)
        throw appError("Test payment was not confirmed.", 400);
    } else if (
      order.paymentMode !== "razorpay" ||
      req.body.razorpay_order_id !== order.razorpayOrderId ||
      !paymentSignatureMatches(
        order.razorpayOrderId,
        req.body.razorpay_payment_id,
        req.body.razorpay_signature,
        env.razorpayKeySecret,
      )
    ) {
      throw appError("Payment could not be verified.", 400);
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await Order.findOne({
          _id: order._id,
          user: req.auth.id,
        }).session(session);
        if (current.paymentStatus !== "paid") {
          if (env.paymentMode === "razorpay") {
            current.razorpayPaymentId = req.body.razorpay_payment_id;
          }
          await completePayment(current, session);
        }
      });
    } finally {
      await session.endSession();
    }
    const confirmed = await Order.findById(order._id);
    res.json({ order: serializeOrder(confirmed) });
  }),
);

router.get(
  "/orders/mine",
  requireAuth("user"),
  asyncRoute(async (req, res) => {
    const orders = await Order.find({ user: req.auth.id })
      .sort({ createdAt: -1 })
      .limit(30);
    res.json({ orders: orders.map(serializeOrder) });
  }),
);

// Admin APIs are protected by a distinct role-scoped cookie and never overlap customer routes.
router.get(
  "/admin/inventory",
  requireAuth("admin"),
  asyncRoute(async (req, res) => {
    const items = await InventoryItem.find().sort({ key: 1 }).lean();
    res.json({ items });
  }),
);

router.patch(
  "/admin/inventory/:key",
  requireAuth("admin"),
  asyncRoute(async (req, res) => {
    const { quantity, lowStockThreshold } = req.body;
    if (
      !Number.isInteger(quantity) ||
      quantity < 0 ||
      !Number.isInteger(lowStockThreshold) ||
      lowStockThreshold < 0
    ) {
      throw appError(
        "Stock and alert threshold must be whole numbers of zero or more.",
        400,
      );
    }
    const item = await InventoryItem.findOneAndUpdate(
      { key: req.params.key },
      { $set: { quantity, lowStockThreshold, lowStockNotified: false } },
      { new: true, runValidators: true },
    );
    if (!item) throw appError("Inventory item not found.", 404);
    res.json({ item });
  }),
);

router.get(
  "/admin/orders",
  requireAuth("admin"),
  asyncRoute(async (req, res) => {
    const orders = await Order.find({ paymentStatus: "paid" })
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(100);
    res.json({
      orders: orders.map((order) => ({
        ...serializeOrder(order),
        customer: order.user
          ? { name: order.user.name, email: order.user.email }
          : null,
      })),
    });
  }),
);

router.patch(
  "/admin/orders/:id/status",
  requireAuth("admin"),
  asyncRoute(async (req, res) => {
    const allowed = ["in_kitchen", "sent_for_delivery", "delivered"];
    if (!allowed.includes(req.body.status))
      throw appError("Choose a valid next order status.", 400);
    const order = await Order.findOne({
      _id: req.params.id,
      paymentStatus: "paid",
    });
    if (!order) throw appError("Paid order not found.", 404);
    const progression = [
      "received",
      "in_kitchen",
      "sent_for_delivery",
      "delivered",
    ];
    if (
      progression.indexOf(req.body.status) !==
      progression.indexOf(order.status) + 1
    ) {
      throw appError(
        "Order statuses must be advanced one step at a time.",
        409,
      );
    }
    order.status = req.body.status;
    order.statusHistory.push({
      status: req.body.status,
      changedAt: new Date(),
    });
    await order.save();
    res.json({ order: serializeOrder(order) });
  }),
);

module.exports = router;
