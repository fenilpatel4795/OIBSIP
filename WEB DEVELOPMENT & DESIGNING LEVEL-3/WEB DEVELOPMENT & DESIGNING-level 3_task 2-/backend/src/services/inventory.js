"use strict";

const InventoryItem = require("../models/InventoryItem");

// Default stock is inserted only when an inventory record does not already exist.
const inventoryDefaults = [
  { key: "bases", label: "Pizza bases", quantity: 80, lowStockThreshold: 20 },
  { key: "sauces", label: "Sauces", quantity: 100, lowStockThreshold: 25 },
  { key: "cheeses", label: "Cheeses", quantity: 100, lowStockThreshold: 25 },
  {
    key: "vegetables",
    label: "Vegetables & toppings",
    quantity: 180,
    lowStockThreshold: 35,
  },
  {
    key: "beverages",
    label: "Beverages",
    quantity: 120,
    lowStockThreshold: 24,
  },
];

// Initialize required inventory categories on the first application boot.
async function initializeInventory() {
  for (const item of inventoryDefaults) {
    await InventoryItem.updateOne(
      { key: item.key },
      { $setOnInsert: item },
      { upsert: true },
    );
  }
}

// Decrement all ingredients in a MongoDB transaction after confirmed payment.
async function consumeInventory(requirements, mongoSession) {
  for (const [key, quantity] of Object.entries(requirements)) {
    if (!quantity) {
      continue;
    }
    const result = await InventoryItem.updateOne(
      { key, quantity: { $gte: quantity } },
      { $inc: { quantity: -quantity } },
      { session: mongoSession },
    );
    if (result.modifiedCount !== 1) {
      const error = new Error(
        `Not enough ${key} in stock to complete this order.`,
      );
      error.statusCode = 409;
      throw error;
    }
  }
}

module.exports = { inventoryDefaults, initializeInventory, consumeInventory };
