"use strict";

// Dashboard elements used to show the signed-in email and handle logout.
const dashboardContent = document.querySelector("#dashboard-content");
const accountEmail = document.querySelector("#account-email");
const logoutButton = document.querySelector("#logout-button");
const dashboardError = document.querySelector("#dashboard-error");

// Check local session state before revealing protected-looking page content.
try {
  const user = DevdayAuth.getCurrentUser();
  if (!user) {
    window.location.replace("index.html");
  } else {
    accountEmail.textContent = user.email;
    dashboardContent.hidden = false;
  }
} catch (error) {
  console.error("Could not verify the current browser session:", error);
  dashboardError.textContent = "Browser storage is unavailable. Return to sign in and try again.";
  dashboardError.hidden = false;
  window.setTimeout(() => window.location.replace("index.html"), 1200);
}

// Clear the current tab session and return to the sign-in page.
logoutButton.addEventListener("click", () => {
  try {
    DevdayAuth.clearSession();
    window.location.replace("index.html");
  } catch (error) {
    console.error("Could not clear the browser session:", error);
    dashboardError.textContent = error.message;
    dashboardError.hidden = false;
  }
});
