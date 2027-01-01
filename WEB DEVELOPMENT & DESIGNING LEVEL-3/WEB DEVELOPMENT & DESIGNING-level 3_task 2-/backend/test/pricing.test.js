"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { priceOrderLines } = require("../src/services/pricing");

test("server prices custom pizzas from trusted catalog data", () => {
  const result = priceOrderLines([
    {
      kind: "pizza",
      pizzaId: "margherita",
      baseId: "hand-stretched",
      sauceId: "san-marzano",
      cheeseId: "fior-di-latte",
      sizeId: "regular",
      toppingIds: ["mushroom"],
    },
  ]);

  assert.equal(result.amountPaise, 36400);
  assert.deepEqual(result.stockRequirements, {
    bases: 1,
    sauces: 1,
    cheeses: 1,
    vegetables: 2,
    beverages: 0,
  });
});

test("party packs allow four to eight pizzas and multiple drink selections", () => {
  const result = priceOrderLines([
    {
      kind: "party",
      pizzaIds: ["margherita", "smoky-paneer", "wild-mushroom", "spicy-corn"],
      beverageIds: ["cola", "mango-lassi", "iced-tea", "sparkling-water"],
    },
  ]);

  assert.equal(result.lines[0].name, "Party pack · 4 pizzas");
  assert.equal(result.discountPaise, 27840);
  assert.equal(result.stockRequirements.beverages, 4);
});

test("rejects incorrect combo counts and unknown menu ids", () => {
  assert.throws(
    () =>
      priceOrderLines([
        {
          kind: "combo",
          comboId: "duo-night",
          pizzaIds: ["margherita"],
          beverageIds: ["cola"],
        },
      ]),
    /required valid pizzas and beverages/,
  );
  assert.throws(
    () =>
      priceOrderLines([
        {
          kind: "pizza",
          pizzaId: "not-on-menu",
          baseId: "hand-stretched",
          sauceId: "san-marzano",
          cheeseId: "fior-di-latte",
          sizeId: "regular",
        },
      ]),
    /valid pizza options/,
  );
});

test("rejects duplicate toppings and party packs outside the four-to-eight limit", () => {
  const pizza = {
    kind: "pizza",
    pizzaId: "margherita",
    baseId: "hand-stretched",
    sauceId: "san-marzano",
    cheeseId: "fior-di-latte",
    sizeId: "regular",
    toppingIds: ["mushroom", "mushroom"],
  };
  assert.throws(() => priceOrderLines([pizza]), /valid pizza options/);
  assert.throws(
    () =>
      priceOrderLines([
        {
          kind: "party",
          pizzaIds: ["margherita", "smoky-paneer", "wild-mushroom"],
          beverageIds: ["cola"],
        },
      ]),
    /required valid pizzas and beverages/,
  );
});
