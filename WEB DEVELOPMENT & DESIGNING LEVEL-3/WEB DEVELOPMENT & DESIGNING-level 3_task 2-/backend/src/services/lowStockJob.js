"use strict";

const cron = require("node-cron");
const InventoryItem = require("../models/InventoryItem");
const { env } = require("../config/env");
const { sendLowStockEmail } = require("./email");

// Alert once when each stock item crosses below its threshold; reset after restock.
async function scanLowStock() {
  const items = await InventoryItem.find().sort({ key: 1 });
  const newlyLow = [];

  for (const item of items) {
    if (item.quantity < item.lowStockThreshold && !item.lowStockNotified) {
      newlyLow.push(item);
    } else if (
      item.quantity >= item.lowStockThreshold &&
      item.lowStockNotified
    ) {
      item.lowStockNotified = false;
      await item.save();
    }
  }

  if (newlyLow.length === 0) {
    return;
  }

  await sendLowStockEmail(newlyLow);
  await InventoryItem.updateMany(
    { _id: { $in: newlyLow.map((item) => item._id) } },
    { $set: { lowStockNotified: true } },
  );
}

// Start a configurable periodic inventory scan and report job failures explicitly.
function startLowStockJob() {
  if (!cron.validate(env.lowStockCron)) {
    throw new Error("LOW_STOCK_CRON is not a valid cron expression.");
  }
  return cron.schedule(env.lowStockCron, () => {
    scanLowStock().catch((error) => {
      console.error("Low-stock notification job failed:", error);
    });
  });
}

module.exports = { scanLowStock, startLowStockJob };
