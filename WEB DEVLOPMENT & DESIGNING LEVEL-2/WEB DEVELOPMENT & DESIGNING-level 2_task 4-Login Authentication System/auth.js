"use strict";

// Page controls shared by login and registration forms.
const authForm = document.querySelector("#auth-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const passwordToggle = document.querySelector(".password-toggle");
const formMessage = document.querySelector("#form-message");
const submitButton = authForm.querySelector(".submit-button");
const authMode = document.body.dataset.authMode;

// Show a clear form-level error without changing or exposing saved account data.
function showFormError(message) {
  formMessage.textContent = message;
  formMessage.hidden = false;
}

// Normalize email consistently so duplicate checks and login are case-insensitive.
function normalizedEmail(value) {
  return value.trim().toLowerCase();
}

// Clear validation state while the user corrects a field.
[emailInput, passwordInput].forEach((input) => {
  input.addEventListener("input", () => {
    input.removeAttribute("aria-invalid");
    formMessage.hidden = true;
    formMessage.textContent = "";
  });
});

// Toggle password visibility while keeping the password value unchanged.
passwordToggle.addEventListener("click", () => {
  const isVisible = passwordInput.type === "text";
  passwordInput.type = isVisible ? "password" : "text";
  passwordToggle.textContent = isVisible ? "Show" : "Hide";
  passwordToggle.setAttribute("aria-label", isVisible ? "Show password" : "Hide password");
  passwordToggle.setAttribute("aria-pressed", String(!isVisible));
});

// Submit a registration or login request entirely within the current browser.
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMessage.hidden = true;
  emailInput.removeAttribute("aria-invalid");
  passwordInput.removeAttribute("aria-invalid");

  const email = normalizedEmail(emailInput.value);
  const password = passwordInput.value;

  if (!email || !password) {
    showFormError("Enter your email and password to continue.");
    if (!email) {
      emailInput.setAttribute("aria-invalid", "true");
      emailInput.focus();
    } else {
      passwordInput.setAttribute("aria-invalid", "true");
      passwordInput.focus();
    }
    return;
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    emailInput.setAttribute("aria-invalid", "true");
    showFormError("Enter a valid email address.");
    emailInput.focus();
    return;
  }

  if (authMode === "register" && (password.length < 8 || !/\d/.test(password))) {
    passwordInput.setAttribute("aria-invalid", "true");
    showFormError("Use at least 8 characters and include at least 1 number.");
    passwordInput.focus();
    return;
  }

  submitButton.disabled = true;
  const submitLabel = submitButton.querySelector("span");
  const originalLabel = submitLabel.textContent;
  submitLabel.textContent = authMode === "register" ? "Creating account…" : "Signing in…";

  try {
    const accounts = DevdayAuth.readUsers();
    const account = accounts.find((savedAccount) => savedAccount.email === email);

    if (authMode === "register") {
      if (account) {
        showFormError("An account with this email already exists.");
        emailInput.setAttribute("aria-invalid", "true");
        emailInput.focus();
        return;
      }

      const newSalt = new Uint8Array(16);
      window.crypto.getRandomValues(newSalt);
      const passwordHash = await DevdayAuth.derivePasswordHash(password, newSalt);
      const newAccount = {
        email,
        salt: DevdayAuth.bytesToHex(newSalt),
        passwordHash: DevdayAuth.bytesToHex(passwordHash),
        createdAt: new Date().toISOString()
      };

      DevdayAuth.writeUsers([...accounts, newAccount]);
      DevdayAuth.createSession(email);
      window.location.assign("dashboard.html");
      return;
    }

    // Unknown and incorrect accounts receive the same generic credential message.
    const salt = account ? DevdayAuth.hexToBytes(account.salt) : new Uint8Array(16);
    const candidateHash = await DevdayAuth.derivePasswordHash(password, salt);
    const passwordMatches = account
      ? DevdayAuth.hashesMatch(candidateHash, DevdayAuth.hexToBytes(account.passwordHash))
      : false;

    if (!account || !passwordMatches) {
      showFormError("Email or password is incorrect.");
      emailInput.setAttribute("aria-invalid", "true");
      passwordInput.setAttribute("aria-invalid", "true");
      passwordInput.focus();
      return;
    }

    DevdayAuth.createSession(email);
    window.location.assign("dashboard.html");
  } catch (error) {
    console.error("Client-side authentication failed:", error);
    showFormError(error instanceof Error ? error.message : "Unable to complete sign-in. Please try again.");
  } finally {
    submitButton.disabled = false;
    submitLabel.textContent = originalLabel;
  }
});

// Return already signed-in users to their current-tab dashboard.
try {
  if (DevdayAuth.getCurrentUser()) {
    window.location.replace("dashboard.html");
  }
} catch (error) {
  console.error("Could not check the current browser session:", error);
  showFormError(error.message);
}
