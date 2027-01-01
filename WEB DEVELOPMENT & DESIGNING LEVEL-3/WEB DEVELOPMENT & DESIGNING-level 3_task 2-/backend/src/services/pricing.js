"use strict";

const {
  pizzas,
  bases,
  sauces,
  cheeses,
  toppings,
  beverages,
  combos,
  sizes,
} = require("../config/catalog");

const byId = (items, id) => items.find((item) => item.id === id);

function invalidOrder(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function priceOrderLines(inputLines) {
  if (
    !Array.isArray(inputLines) ||
    inputLines.length < 1 ||
    inputLines.length > 20
  ) {
    throw invalidOrder("Add between 1 and 20 items to your order.");
  }

  const stockRequirements = {
    bases: 0,
    sauces: 0,
    cheeses: 0,
    vegetables: 0,
    beverages: 0,
  };
  let subtotalPaise = 0;
  let discountPaise = 0;
  const lines = inputLines.map((line) => {
    if (!line || typeof line !== "object") {
      throw invalidOrder("One of the order items is invalid.");
    }

    if (line.kind === "pizza") {
      const pizza = byId(pizzas, line.pizzaId);
      const base = byId(bases, line.baseId);
      const sauce = byId(sauces, line.sauceId);
      const cheese = byId(cheeses, line.cheeseId);
      const size = byId(sizes, line.sizeId);
      const toppingIds = Array.isArray(line.toppingIds) ? line.toppingIds : [];
      const selectedToppings = toppingIds.map((id) => byId(toppings, id));
      if (
        !pizza ||
        !base ||
        !sauce ||
        !cheese ||
        !size ||
        selectedToppings.some((item) => !item) ||
        new Set(toppingIds).size !== toppingIds.length ||
        toppingIds.length > 6
      ) {
        throw invalidOrder("Choose valid pizza options before ordering.");
      }
      const unitPricePaise = Math.round(
        (pizza.price +
          base.price +
          sauce.price +
          cheese.price +
          selectedToppings.reduce((sum, item) => sum + item.price, 0)) *
          size.multiplier *
          100,
      );
      stockRequirements.bases += 1;
      stockRequirements.sauces += 1;
      stockRequirements.cheeses += 1;
      stockRequirements.vegetables +=
        pizza.vegetables + selectedToppings.length;
      subtotalPaise += unitPricePaise;
      return {
        kind: "pizza",
        name: pizza.name,
        description: `${size.name} · ${base.name} · ${sauce.name} · ${cheese.name}`,
        quantity: 1,
        unitPricePaise,
      };
    }

    if (line.kind === "combo" || line.kind === "party") {
      const isParty = line.kind === "party";
      const combo = isParty ? null : byId(combos, line.comboId);
      const pizzaIds = Array.isArray(line.pizzaIds) ? line.pizzaIds : [];
      const beverageIds = Array.isArray(line.beverageIds)
        ? line.beverageIds
        : [];
      const chosenPizzas = pizzaIds.map((id) => byId(pizzas, id));
      const chosenBeverages = beverageIds.map((id) => byId(beverages, id));
      const expectedPizzas = isParty
        ? pizzaIds.length
        : combo && combo.pizzaCount;
      const expectedBeverages = isParty
        ? beverageIds.length
        : combo && combo.beverageCount;
      if (
        (isParty &&
          (pizzaIds.length < 4 ||
            pizzaIds.length > 8 ||
            beverageIds.length < 1 ||
            beverageIds.length > 16)) ||
        (!isParty &&
          (!combo ||
            pizzaIds.length !== expectedPizzas ||
            beverageIds.length !== expectedBeverages)) ||
        chosenPizzas.some((item) => !item) ||
        chosenBeverages.some((item) => !item)
      ) {
        throw invalidOrder(
          "Choose the required valid pizzas and beverages for this offer.",
        );
      }
      const itemTotal =
        chosenPizzas.reduce((sum, item) => sum + item.price, 0) +
        chosenBeverages.reduce((sum, item) => sum + item.price, 0);
      const discountPercent = isParty ? 15 : combo.discountPercent;
      const lineDiscountPaise = Math.round(itemTotal * discountPercent);
      const unitPricePaise = itemTotal * 100 - lineDiscountPaise;
      stockRequirements.bases += chosenPizzas.length;
      stockRequirements.sauces += chosenPizzas.length;
      stockRequirements.cheeses += chosenPizzas.length;
      stockRequirements.vegetables += chosenPizzas.reduce(
        (sum, item) => sum + item.vegetables,
        0,
      );
      stockRequirements.beverages += chosenBeverages.length;
      subtotalPaise += itemTotal * 100;
      discountPaise += lineDiscountPaise;
      return {
        kind: line.kind,
        name: isParty
          ? `Party pack · ${chosenPizzas.length} pizzas`
          : combo.name,
        description: `${chosenPizzas.map((item) => item.name).join(", ")} · ${chosenBeverages.map((item) => item.name).join(", ")}`,
        quantity: 1,
        unitPricePaise,
        discountPaise: lineDiscountPaise,
      };
    }

    throw invalidOrder("Choose a valid menu item.");
  });

  return {
    lines,
    stockRequirements,
    subtotalPaise,
    discountPaise,
    amountPaise: subtotalPaise - discountPaise,
  };
}

module.exports = { priceOrderLines };
