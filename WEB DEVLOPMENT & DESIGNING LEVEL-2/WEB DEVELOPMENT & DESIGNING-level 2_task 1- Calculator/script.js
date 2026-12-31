"use strict";

// DOM references for the display and the calculator's interactive buttons.
const expressionDisplay = document.querySelector("#expression-display");
const mainDisplay = document.querySelector("#main-display");
const calculatorButtons = document.querySelectorAll(".key");

// Calculator state stores the completed expression and the number being entered.
let expressionTokens = [];
let currentEntry = "0";
let awaitingOperand = false;
let hasEvaluated = false;
let errorMessage = "";

// Group large results and limit displayed decimal places.
const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 10
});

// Convert the internal operator symbols to the symbols shown in the expression.
function formatToken(token) {
  switch (token) {
    case "+":
      return "+";
    case "*":
      return "×";
    case "/":
      return "÷";
    case "-":
      return "−";
    default:
      return numberFormatter.format(parseFloat(token));
  }
}

// Render the current entry, expression, or calculation error to the display.
function renderDisplay() {
  mainDisplay.classList.toggle("is-error", Boolean(errorMessage));

  // Show the error in the main display and keep the attempted expression visible.
  if (errorMessage) {
    mainDisplay.textContent = errorMessage;
    expressionDisplay.textContent = expressionTokens.map(formatToken).join(" ");
    return;
  }

  mainDisplay.textContent = hasEvaluated
    ? numberFormatter.format(parseFloat(currentEntry))
    : currentEntry;

  // Use a helpful prompt until the user enters a value or selects an operator.
  if (expressionTokens.length === 0 && currentEntry === "0" && !hasEvaluated) {
    expressionDisplay.textContent = "Ready for a calculation";
    return;
  }

  const visibleTokens = expressionTokens.map(formatToken);
  if (hasEvaluated) {
    expressionDisplay.textContent = `${visibleTokens.join(" ")} =`;
  } else {
    if (!awaitingOperand) {
      visibleTokens.push(currentEntry);
    }
    expressionDisplay.textContent = visibleTokens.join(" ");
  }
}

// Reset the expression, entry, and error state to the initial calculator screen.
function clearCalculator() {
  expressionTokens = [];
  currentEntry = "0";
  awaitingOperand = false;
  hasEvaluated = false;
  errorMessage = "";
  renderDisplay();
}

// Start a new calculation when a digit or decimal follows a completed result.
function startNewEntry() {
  if (hasEvaluated || errorMessage) {
    clearCalculator();
  }
}

// Append a digit while keeping leading zeroes and entry length under control.
function enterDigit(digit) {
  startNewEntry();

  // Begin a fresh operand after an operator; otherwise extend the active number.
  if (awaitingOperand) {
    currentEntry = digit;
    awaitingOperand = false;
  } else if (currentEntry === "0") {
    currentEntry = digit;
  } else if (currentEntry.length < 16) {
    currentEntry += digit;
  }

  renderDisplay();
}

// Add a decimal point to the current number only once.
function enterDecimal() {
  startNewEntry();

  if (awaitingOperand) {
    currentEntry = "0.";
    awaitingOperand = false;
  } else if (!currentEntry.includes(".")) {
    currentEntry += ".";
  }

  renderDisplay();
}

// Store an operator, replacing a pending operator when necessary.
function enterOperator(operator) {
  if (errorMessage) {
    clearCalculator();
  }

  if (hasEvaluated) {
    expressionTokens = [currentEntry];
    hasEvaluated = false;
  }

  // Replace an unfinished operator; otherwise commit the current number first.
  if (awaitingOperand) {
    expressionTokens[expressionTokens.length - 1] = operator;
  } else {
    expressionTokens.push(currentEntry, operator);
    awaitingOperand = true;
  }

  renderDisplay();
}

// Remove the latest digit or undo the most recently entered operator.
function deleteLastCharacter() {
  if (errorMessage) {
    clearCalculator();
    return;
  }

  // A completed result becomes a new editable number when backspace is pressed.
  if (hasEvaluated) {
    expressionTokens = [];
    hasEvaluated = false;
  }

  // Remove an operator and its stored left operand, or shorten the current entry.
  if (awaitingOperand) {
    expressionTokens.pop();
    expressionTokens.pop();
    awaitingOperand = false;
  } else if (currentEntry.length > 1) {
    currentEntry = currentEntry.slice(0, -1);
    if (currentEntry === "-") {
      currentEntry = "0";
    }
  } else {
    currentEntry = "0";
  }

  renderDisplay();
}

// Apply multiplication and division immediately to preserve normal precedence.
function evaluateExpression(tokens) {
  // Store additive terms while reducing each multiplication or division in order.
  const values = [parseFloat(tokens[0])];
  const additiveOperators = [];

  for (let index = 1; index < tokens.length; index += 2) {
    const operator = tokens[index];
    const nextValue = parseFloat(tokens[index + 1]);

    switch (operator) {
      case "*": {
        const product = values.pop() * nextValue;
        if (!Number.isFinite(product)) {
          return { error: "Result is too large" };
        }
        values.push(product);
        break;
      }
      case "/": {
        if (nextValue === 0) {
          return { error: "Cannot divide by zero" };
        }
        const quotient = values.pop() / nextValue;
        if (!Number.isFinite(quotient)) {
          return { error: "Result is too large" };
        }
        values.push(quotient);
        break;
      }
      case "+":
      case "-":
        additiveOperators.push(operator);
        values.push(nextValue);
        break;
      default:
        return { error: "Invalid expression" };
    }
  }

  // Reduce the remaining addition and subtraction from left to right.
  let result = values[0];
  for (let index = 0; index < additiveOperators.length; index += 1) {
    switch (additiveOperators[index]) {
      case "+":
        result += values[index + 1];
        break;
      case "-":
        result -= values[index + 1];
        break;
      default:
        return { error: "Invalid expression" };
    }

    if (!Number.isFinite(result)) {
      return { error: "Result is too large" };
    }
  }

  return { value: Number(result.toPrecision(12)) };
}

// Evaluate the current expression and show a useful message for invalid results.
function calculateResult() {
  // Ignore incomplete expressions and repeated equals presses.
  if (hasEvaluated || awaitingOperand || expressionTokens.length === 0) {
    return;
  }

  const completeExpression = [...expressionTokens, currentEntry];
  const outcome = evaluateExpression(completeExpression);
  expressionTokens = completeExpression;

  if (outcome.error) {
    errorMessage = outcome.error;
    hasEvaluated = false;
  } else {
    currentEntry = String(outcome.value);
    hasEvaluated = true;
  }

  awaitingOperand = false;
  renderDisplay();
}

// Route button and keyboard actions through the same calculator operations.
function performAction(action, value) {
  // Use one action dispatcher so mouse and keyboard input behave consistently.
  switch (action) {
    case "digit":
      enterDigit(value);
      break;
    case "decimal":
      enterDecimal();
      break;
    case "operator":
      enterOperator(value);
      break;
    case "equals":
      calculateResult();
      break;
    case "clear":
      clearCalculator();
      break;
    case "delete":
      deleteLastCharacter();
      break;
    default:
      break;
  }
}

// Attach click handlers to every keypad button without inline HTML handlers.
calculatorButtons.forEach((button) => {
  button.addEventListener("click", () => {
    performAction(button.dataset.action, button.dataset.value);
  });
});

// Support standard calculator keys, Enter, Escape, and Backspace from the keyboard.
document.addEventListener("keydown", (event) => {
  // Leave browser and assistive-technology shortcuts untouched.
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }

  if (/^\d$/.test(event.key)) {
    event.preventDefault();
    performAction("digit", event.key);
    return;
  }

  // Map printable operators and common control keys to calculator actions.
  const keyboardActions = {
    ".": ["decimal"],
    "+": ["operator", "+"],
    "-": ["operator", "-"],
    "*": ["operator", "*"],
    "/": ["operator", "/"],
    Enter: ["equals"],
    "=": ["equals"],
    Backspace: ["delete"],
    Escape: ["clear"],
    Delete: ["clear"]
  };
  const action = keyboardActions[event.key];

  if (action) {
    event.preventDefault();
    performAction(action[0], action[1]);
  }
});
