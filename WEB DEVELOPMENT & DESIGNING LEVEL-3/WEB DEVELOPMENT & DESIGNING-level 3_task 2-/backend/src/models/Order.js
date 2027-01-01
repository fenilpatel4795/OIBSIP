"use strict";

const mongoose = require("mongoose");

// Persist server-priced line items, payment state, stock requirements, and delivery progress.
const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    lines: { type: [mongoose.Schema.Types.Mixed], required: true },
    stockRequirements: { type: Map, of: Number, required: true },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "INR", enum: ["INR"] },
    paymentMode: { type: String, enum: ["mock", "razorpay"], required: true },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "pending",
      index: true,
    },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    status: {
      type: String,
      enum: [
        "awaiting_payment",
        "received",
        "in_kitchen",
        "sent_for_delivery",
        "delivered",
      ],
      default: "awaiting_payment",
      index: true,
    },
    statusHistory: {
      type: [{ status: String, changedAt: { type: Date, default: Date.now } }],
      default: [],
    },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Order", orderSchema);
