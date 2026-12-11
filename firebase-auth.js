
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// 1. Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyAZpJF419H4sslDH5M0HROvTuoBIm-OYTg",
  authDomain:  "recipe-finder-21418.firebaseapp.com",
  projectId:  "recipe-finder-21418",
  storageBucket:  "recipe-finder-21418.firebasestorage.app",
  messagingSenderId: "1084490054675",
  appId: "1:1084490054675:web:c8a5770ea5137a88ce53e6",
};

// 2. Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// 3. HTML Elements
const emailInput = document.getElementById("auth-email");
const passwordInput = document.getElementById("auth-password");

const loginBtn = document.getElementById("login-btn");
const signupBtn = document.getElementById("signup-btn");
const googleBtn = document.getElementById("google-btn");
const logoutBtn = document.getElementById("logout-btn");

const authStatus = document.getElementById("auth-status");
const authForm = document.getElementById("auth-form");
const userInfo = document.getElementById("user-info");
const userEmail = document.getElementById("user-email");

function showMessage(message, isError = false) {
  authStatus.textContent = message;
  authStatus.style.color = isError ? "#fb7185" : "#4ade80";
}

function getFriendlyError(error) {
  const messages = {
    "auth/email-already-in-use":
      "This email is already registered. Please log in.",

    "auth/invalid-email":
      "Please enter a valid email address.",

    "auth/weak-password":
      "Password must contain at least 6 characters.",

    "auth/invalid-credential":
      "Invalid email or password.",

    "auth/user-disabled":
      "This account has been disabled.",

    "auth/popup-closed-by-user":
      "Google login was cancelled.",

    "auth/network-request-failed":
      "Network error. Please check your internet connection.",

    "auth/too-many-requests":
      "Too many attempts. Please try again later."
  };

  return messages[error.code] ||
    error.message ||
    "Something went wrong. Please try again.";
}

// 4. Create New Account
signupBtn.addEventListener("click", async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Enter email and password.", true);
    return;
  }

  try {
    showMessage("Creating your account...");

    await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    showMessage("Account created successfully!");

    authForm.reset();

  } catch (error) {
    console.error(error);
    showMessage(getFriendlyError(error), true);
  }
});

// 5. Login Existing User
loginBtn.addEventListener("click", async () => {
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Enter email and password.", true);
    return;
  }

  try {
    showMessage("Logging in...");

    await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    showMessage("Login successful!");

    authForm.reset();

  } catch (error) {
    console.error(error);
    showMessage(getFriendlyError(error), true);
  }
});

// 6. Google Authentication
googleBtn.addEventListener("click", async () => {
  try {
    showMessage("Connecting to Google...");

    await signInWithPopup(auth, googleProvider);

    showMessage("Google login successful!");

  } catch (error) {
    console.error(error);
    showMessage(getFriendlyError(error), true);
  }
});

// 7. Logout
logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    showMessage("You have logged out successfully.");
  } catch (error) {
    console.error(error);
    showMessage(getFriendlyError(error), true);
  }
});

// 8. Check Login Status Automatically
setPersistence(auth, browserLocalPersistence)
  .catch((error) => {
    console.error("Persistence error:", error);
  });

onAuthStateChanged(auth, (user) => {
  if (user) {
    authForm.classList.add("hidden");
    userInfo.classList.remove("hidden");

    userEmail.textContent =
      user.displayName || user.email;

    showMessage("Welcome to CraveCraft!");

    console.log("Authenticated user:", user.uid);

  } else {
    authForm.classList.remove("hidden");
    userInfo.classList.add("hidden");

    userEmail.textContent = "";
  }
});
