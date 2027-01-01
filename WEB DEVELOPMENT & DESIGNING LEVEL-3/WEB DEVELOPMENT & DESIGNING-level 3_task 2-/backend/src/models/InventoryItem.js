"use strict";

const mongoose = require("mongoose");

// Track ingredient stock and alert state by a stable inventory key.
const inventoryItemSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: ["bases", "sauces", "cheeses", "vegetables", "beverages"],
    },
    label: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0 },
    lowStockNotified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

module.exports = mongoose.model("InventoryItem", inventoryItemSchema);
