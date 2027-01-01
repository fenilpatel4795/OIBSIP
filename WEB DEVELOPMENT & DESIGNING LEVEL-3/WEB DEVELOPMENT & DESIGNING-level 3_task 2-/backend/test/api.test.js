"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("../src/server");

test("public menu is available while admin inventory remains protected", async (t) => {
  const server = app.listen(0);
  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const [menuResponse, inventoryResponse, missingResponse, malformedResponse] =
    await Promise.all([
      fetch(`${baseUrl}/menu`),
      fetch(`${baseUrl}/admin/inventory`),
      fetch(`${baseUrl}/missing`),
      fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      }),
    ]);
  const menu = await menuResponse.json();
  const inventory = await inventoryResponse.json();
  const missing = await missingResponse.json();
  const malformed = await malformedResponse.json();

  assert.equal(menuResponse.status, 200);
  assert.equal(menu.pizzas.length, 6);
  assert.equal(menu.combos.length, 3);
  assert.equal(inventoryResponse.status, 401);
  assert.match(inventory.error, /sign in/i);
  assert.equal(missingResponse.status, 404);
  assert.equal(missing.error, "API route not found.");
  assert.equal(malformedResponse.status, 400);
  assert.equal(malformed.error, "Request body must be valid JSON.");
});
