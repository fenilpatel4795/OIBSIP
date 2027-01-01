"use strict";

// Keep demo account records and the current tab session under separate storage keys.
const DevdayAuth = (() => {
  const USERS_KEY = "devday.client-auth.users.v1";
  const SESSION_KEY = "devday.client-auth.session.v1";
  const PBKDF2_ITERATIONS = 210000;
  const HASH_BYTES = 32;

  // Encode byte arrays as lowercase hex so salts and derived hashes can be stored.
  function bytesToHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  // Convert stored hex strings back to bytes for constant-time hash comparison.
  function hexToBytes(hex) {
    if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
      throw new Error("Stored account data is invalid.");
    }

    return new Uint8Array(hex.match(/.{2}/g).map((pair) => Number.parseInt(pair, 16)));
  }

  // Load and validate the account collection without silently replacing corrupt data.
  function readUsers() {
    let serializedUsers;
    try {
      serializedUsers = window.localStorage.getItem(USERS_KEY);
    } catch (error) {
      throw new Error("Browser storage is unavailable. Use this app on localhost or HTTPS and allow site storage.");
    }

    if (serializedUsers === null) {
      return [];
    }

    let users;
    try {
      users = JSON.parse(serializedUsers);
    } catch (error) {
      throw new Error("Saved account data could not be read. Clear this demo's browser storage to start over.");
    }

    if (!Array.isArray(users) || users.some((user) => (
      !user ||
      typeof user.email !== "string" ||
      typeof user.salt !== "string" ||
      typeof user.passwordHash !== "string" ||
      typeof user.createdAt !== "string"
    ))) {
      throw new Error("Saved account data has an unexpected format.");
    }

    return users;
  }

  // Derive a salted password hash with a deliberately expensive browser-side KDF.
  async function derivePasswordHash(password, salt) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("Secure password hashing is unavailable. Open the app on localhost or HTTPS.");
    }

    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const derivedBits = await window.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt,
        iterations: PBKDF2_ITERATIONS
      },
      keyMaterial,
      HASH_BYTES * 8
    );
    return new Uint8Array(derivedBits);
  }

  // Compare derived hashes without returning early on the first differing byte.
  function hashesMatch(first, second) {
    if (first.length !== second.length) {
      return false;
    }

    let difference = 0;
    for (let index = 0; index < first.length; index += 1) {
      difference |= first[index] ^ second[index];
    }
    return difference === 0;
  }

  // Save a fully validated account array and surface quota or permission errors.
  function writeUsers(users) {
    try {
      window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (error) {
      throw new Error("This browser could not save the account. Check available storage and try again.");
    }
  }

  // Create a random tab session marker after a successful registration or login.
  function createSession(email) {
    const randomBytes = new Uint8Array(24);
    window.crypto.getRandomValues(randomBytes);

    const session = {
      email,
      token: bytesToHex(randomBytes),
      createdAt: new Date().toISOString()
    };

    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) {
      throw new Error("This browser could not create a session. Allow session storage and try again.");
    }
  }

  // Read the current tab session and confirm its email still belongs to a saved account.
  function getCurrentUser() {
    let serializedSession;
    try {
      serializedSession = window.sessionStorage.getItem(SESSION_KEY);
    } catch (error) {
      throw new Error("Browser session storage is unavailable.");
    }

    if (!serializedSession) {
      return null;
    }

    let currentSession;
    try {
      currentSession = JSON.parse(serializedSession);
    } catch (error) {
      clearSession();
      return null;
    }

    if (
      !currentSession ||
      typeof currentSession.email !== "string" ||
      typeof currentSession.token !== "string" ||
      !/^[0-9a-f]{48}$/i.test(currentSession.token)
    ) {
      clearSession();
      return null;
    }

    const user = readUsers().find((account) => account.email === currentSession.email);
    if (!user) {
      clearSession();
      return null;
    }
    return { email: user.email, createdAt: user.createdAt };
  }

  // Remove the local tab session on logout or when stored session data is invalid.
  function clearSession() {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      throw new Error("Browser session storage could not be cleared.");
    }
  }

  // Register the public methods used by the login and dashboard page scripts.
  return Object.freeze({
    readUsers,
    derivePasswordHash,
    hashesMatch,
    bytesToHex,
    hexToBytes,
    writeUsers,
    createSession,
    getCurrentUser,
    clearSession
  });
})();
