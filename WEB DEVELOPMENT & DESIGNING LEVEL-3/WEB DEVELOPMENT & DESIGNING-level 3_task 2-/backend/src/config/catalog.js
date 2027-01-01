"use strict";

// Trusted menu and price data; the API calculates totals from these values only.
const pizzas = [
  {
    id: "margherita",
    name: "Garden Margherita",
    description: "San Marzano tomato, fior di latte, basil.",
    price: 329,
    vegetables: 1,
  },
  {
    id: "smoky-paneer",
    name: "Smoky Paneer",
    description: "Tandoori paneer, red onion, mint crema.",
    price: 399,
    vegetables: 2,
  },
  {
    id: "wild-mushroom",
    name: "Wild Mushroom",
    description: "Roasted mushroom, thyme, aged cheese.",
    price: 419,
    vegetables: 2,
  },
  {
    id: "roasted-pepper",
    name: "Roasted Pepper",
    description: "Sweet peppers, olives, oregano, mozzarella.",
    price: 389,
    vegetables: 3,
  },
  {
    id: "spicy-corn",
    name: "Hot Honey Corn",
    description: "Charred corn, jalapeño, chilli honey.",
    price: 369,
    vegetables: 2,
  },
  {
    id: "classic-pepperoni",
    name: "Classic Pepperoni",
    description: "Pepperoni, tomato, mozzarella, herbs.",
    price: 449,
    vegetables: 0,
  },
];

// Customizable ingredients that map directly to inventory records.
const bases = [
  { id: "hand-stretched", name: "Hand-stretched", price: 0 },
  { id: "whole-wheat", name: "Whole wheat", price: 40 },
  { id: "thin-crust", name: "Thin & crisp", price: 30 },
];
const sauces = [
  { id: "san-marzano", name: "San Marzano tomato", price: 0 },
  { id: "pesto", name: "Basil pesto", price: 35 },
  { id: "smoky-bbq", name: "Smoky BBQ", price: 25 },
];
const cheeses = [
  { id: "fior-di-latte", name: "Fior di latte", price: 0 },
  { id: "aged-cheddar", name: "Aged cheddar", price: 30 },
  { id: "plant-based", name: "Plant-based", price: 45 },
];
const toppings = [
  { id: "mushroom", name: "Roasted mushroom", price: 35, vegetables: 1 },
  { id: "jalapeno", name: "Jalapeño", price: 25, vegetables: 1 },
  { id: "olive", name: "Kalamata olives", price: 30, vegetables: 1 },
  { id: "red-onion", name: "Red onion", price: 20, vegetables: 1 },
  { id: "roasted-pepper", name: "Roasted pepper", price: 30, vegetables: 1 },
  { id: "sweet-corn", name: "Sweet corn", price: 25, vegetables: 1 },
];
const beverages = [
  { id: "cola", name: "Cola", price: 70 },
  { id: "lemon-soda", name: "Fresh lemon soda", price: 90 },
  { id: "iced-tea", name: "Peach iced tea", price: 100 },
  { id: "sparkling-water", name: "Sparkling water", price: 60 },
  { id: "mango-lassi", name: "Mango lassi", price: 110 },
];

// Three shareable combinations: two-pizza, three-pizza, and pizza-with-drinks.
const combos = [
  {
    id: "duo-night",
    name: "The Duo Night",
    description: "Two pizzas, two drinks. Your sofa called.",
    pizzaCount: 2,
    beverageCount: 2,
    discountPercent: 10,
  },
  {
    id: "trio-table",
    name: "The Trio Table",
    description: "Three pizzas, three drinks. Bring your people.",
    pizzaCount: 3,
    beverageCount: 3,
    discountPercent: 12,
  },
  {
    id: "pizza-sips",
    name: "Pizza & Sips",
    description: "One signature pizza with two drinks.",
    pizzaCount: 1,
    beverageCount: 2,
    discountPercent: 8,
  },
];

const sizes = [
  { id: "regular", name: "Regular", multiplier: 1 },
  { id: "large", name: "Large", multiplier: 1.25 },
];

// Expose menu data to routes and order-pricing helpers.
module.exports = {
  pizzas,
  bases,
  sauces,
  cheeses,
  toppings,
  beverages,
  combos,
  sizes,
};
