
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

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
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// 1. Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyAZpJF419H4sslDH5M0HROvTuoBIm-OYTg",
  authDomain: "recipe-finder-21418.firebaseapp.com",
  projectId: "recipe-finder-21418",
  storageBucket: "recipe-finder-21418.firebasestorage.app",
  messagingSenderId:"1084490054675",
  appId:  "1:1084490054675:web:c8a5770ea5137a88ce53e6",
};

// 2. Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// 3. Identify current page
const isLoginPage =
  window.location.pathname.endsWith("/login.html") ||
  window.location.pathname === "login.html";

// 4. Authentication message
function showMessage(message, isError = false) {
  const messageElement = document.getElementById("auth-message");

  if (messageElement) {
    messageElement.textContent = message;
    messageElement.style.color =
      isError ? "#fb7185" : "#4ade80";
  }
}

// 5. Friendly error messages
function getErrorMessage(error) {
  const errors = {
    "auth/email-already-in-use":
      "This email is already registered.",

    "auth/invalid-email":
      "Please enter a valid email.",

    "auth/weak-password":
      "Password must contain at least 6 characters.",

    "auth/invalid-credential":
      "Incorrect email or password.",

    "auth/popup-closed-by-user":
      "Google login was cancelled.",

    "auth/network-request-failed":
      "Please check your internet connection.",

    "auth/too-many-requests":
      "Too many attempts. Try again later."
  };

  return errors[error.code] ||
    "Something went wrong. Please try again.";
}

// 6. Set persistent login session
await setPersistence(auth, browserLocalPersistence);

// 7. Login and Register Page Logic
if (isLoginPage) {

  const authForm = document.getElementById("auth-form");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");

  const submitBtn = document.getElementById("submit-btn");
  const switchBtn = document.getElementById("switch-mode");
  const switchQuestion = document.getElementById("switch-question");
  const subtitle = document.getElementById("form-subtitle");
  const googleBtn = document.getElementById("google-btn");

  let isRegisterMode = false;

  // Switch between Login and Register
  switchBtn.addEventListener("click", () => {

    isRegisterMode = !isRegisterMode;

    submitBtn.textContent =
      isRegisterMode ? "Create Account" : "Login";

    subtitle.textContent =
      isRegisterMode
        ? "Create your CraveCraft account."
        : "Welcome back! Login to continue.";

    switchQuestion.textContent =
      isRegisterMode
        ? "Already have an account?"
        : "Don't have an account?";

    switchBtn.textContent =
      isRegisterMode ? "Login" : "Sign Up";

    passwordInput.autocomplete =
      isRegisterMode ? "new-password" : "current-password";

    showMessage("");
  });

  // Login / Registration
  authForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please fill all fields.", true);
      return;
    }

    submitBtn.disabled = true;

    try {

      if (isRegisterMode) {

        showMessage("Creating your account...");

        await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

      } else {

        showMessage("Logging in...");

        await signInWithEmailAndPassword(
          auth,
          email,
          password
        );

      }

      // Auth state observer redirects after success

    } catch (error) {

      console.error(error);
      showMessage(getErrorMessage(error), true);

    } finally {
      submitBtn.disabled = false;
    }
  });

  // Google Login
  googleBtn.addEventListener("click", async () => {

    googleBtn.disabled = true;

    try {

      showMessage("Connecting to Google...");

      await signInWithPopup(auth, googleProvider);

    } catch (error) {

      console.error(error);
      showMessage(getErrorMessage(error), true);

    } finally {
      googleBtn.disabled = false;
    }
  });

}

// 8. Authentication State Listener
onAuthStateChanged(auth, (user) => {

  if (isLoginPage) {

    // Already logged-in users go to recipe page
    if (user) {
      window.location.replace("./index.html");
    }

  } else {

    // Protect the main recipe page
    if (!user) {
      window.location.replace("./login.html");
      return;
    }

    // Show page after authentication is verified
    document.body.classList.remove("auth-checking");

    // Display current user
    const userEmail = document.getElementById("current-user");

    if (userEmail) {
      userEmail.textContent =
        user.displayName || user.email;
    }

  }

});

// 9. Logout
const logoutBtn = document.getElementById("logout-btn");

if (logoutBtn) {

  logoutBtn.addEventListener("click", async () => {

    logoutBtn.disabled = true;

    try {

      await signOut(auth);

      window.location.replace("./login.html");

    } catch (error) {

      console.error(error);
      logoutBtn.disabled = false;
      alert("Unable to logout. Please try again.");

    }

  });

}
