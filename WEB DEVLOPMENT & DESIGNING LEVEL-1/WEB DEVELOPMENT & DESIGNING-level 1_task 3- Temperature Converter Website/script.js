"use strict";

// DOM references used by the form, validation feedback, and result display.
const form = document.querySelector("#converter-form");
const temperatureInput = document.querySelector("#temperature");
const inputUnit = document.querySelector("#input-unit");
const temperatureError = document.querySelector("#temperature-error");
const formStatus = document.querySelector("#form-status");
const resultCaption = document.querySelector("#result-caption");

const resultOutputs = {
  celsius: document.querySelector("#result-celsius"),
  fahrenheit: document.querySelector("#result-fahrenheit"),
  kelvin: document.querySelector("#result-kelvin")
};

// Unit labels and absolute-zero limits used to validate each input scale.
const unitDetails = {
  celsius: { label: "°C", minimum: -273.15 },
  fahrenheit: { label: "°F", minimum: -459.67 },
  kelvin: { label: "K", minimum: 0 }
};

const numericPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2
});
let hasAttemptedConversion = false;

// Keep status messages and displayed results synchronized with the current input.
function setStatus(message, isError) {
  formStatus.textContent = message;
  formStatus.hidden = !message;
  formStatus.classList.toggle("is-error", Boolean(isError));
}

function clearResults() {
  Object.values(resultOutputs).forEach((output) => {
    output.textContent = "—";
  });
  resultCaption.textContent = "Enter a value to see the conversion.";
}

// Validate numeric input and reject temperatures below absolute zero.
function validateTemperature(showEmptyMessage) {
  const rawValue = temperatureInput.value.trim();
  let message = "";

  if (!rawValue) {
    if (showEmptyMessage) {
      message = "Enter a temperature value.";
    }
  } else if (!numericPattern.test(rawValue) || !Number.isFinite(Number(rawValue))) {
    message = "Enter a valid number, such as 21.5.";
  } else {
    const value = Number(rawValue);
    const unit = unitDetails[inputUnit.value];

    if (value < unit.minimum) {
      message = `Temperature cannot be below absolute zero (${numberFormatter.format(unit.minimum)} ${unit.label}).`;
    }
  }

  temperatureInput.setAttribute("aria-invalid", String(Boolean(message)));
  temperatureError.textContent = message;
  temperatureError.hidden = !message;
  return { isValid: !message, value: Number(rawValue) };
}

// Convert the selected input unit to Celsius as the shared calculation basis.
function convertToCelsius(value, unit) {
  if (unit === "fahrenheit") {
    return (value - 32) * 5 / 9;
  }

  if (unit === "kelvin") {
    return value - 273.15;
  }

  return value;
}

function formatTemperature(value) {
  const normalizedValue = Object.is(value, -0) ? 0 : value;
  return numberFormatter.format(normalizedValue);
}

// Calculate and render all three units, preserving exact absolute-zero values.
function showResults(value, unit) {
  let results;

  if (value === unitDetails[unit].minimum) {
    results = { celsius: -273.15, fahrenheit: -459.67, kelvin: 0 };
  } else {
    const celsius = convertToCelsius(value, unit);
    results = {
      celsius,
      fahrenheit: celsius * 9 / 5 + 32,
      kelvin: celsius + 273.15
    };
  }

  if (!Object.values(results).every(Number.isFinite)) {
    setStatus("That value is too large to convert accurately.", true);
    clearResults();
    return false;
  }

  Object.entries(results).forEach(([resultUnit, resultValue]) => {
    resultOutputs[resultUnit].textContent = formatTemperature(resultValue);
  });

  resultCaption.textContent = `Converted from ${formatTemperature(value)} ${unitDetails[unit].label}.`;
  return true;
}

// Revalidate while typing and clear results that no longer match the input.
temperatureInput.addEventListener("input", () => {
  validateTemperature(hasAttemptedConversion || Boolean(temperatureInput.value.trim()));
  clearResults();
  setStatus("", false);
});

// Recheck the absolute-zero limit whenever the selected input unit changes.
inputUnit.addEventListener("change", () => {
  clearResults();
  setStatus("", false);

  if (hasAttemptedConversion || temperatureInput.value.trim()) {
    validateTemperature(true);
  }
});

// Validate the submitted value before calculating and displaying conversions.
form.addEventListener("submit", (event) => {
  event.preventDefault();
  hasAttemptedConversion = true;

  const { isValid, value } = validateTemperature(true);
  if (!isValid) {
    clearResults();
    setStatus("Check the temperature value and try again.", true);
    temperatureInput.focus();
    return;
  }

  if (showResults(value, inputUnit.value)) {
    setStatus("Conversion complete.", false);
  } else {
    temperatureInput.focus();
  }
});
