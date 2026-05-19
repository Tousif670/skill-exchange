import {
	createUserWithEmailAndPassword,
	signInWithEmailAndPassword,
	signOut,
	onAuthStateChanged,
	updateProfile
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
	doc,
	serverTimestamp,
	setDoc
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { auth, db } from "../firebase/config.js";

const page = document.body.dataset.page;
const messageEl = document.getElementById("authMessage") || document.getElementById("dashboardMessage");

function setMessage(message, isError = false) {
	if (!messageEl) {
		return;
	}

	messageEl.textContent = message;
	messageEl.classList.toggle("error", isError);
}

function formatFirebaseError(error) {
	if (!error || !error.code) {
		return "Something went wrong. Please try again.";
	}

	const map = {
		"auth/email-already-in-use": "This email is already registered.",
		"auth/invalid-email": "Please enter a valid email address.",
		"auth/weak-password": "Password should be at least 6 characters.",
		"auth/invalid-credential": "Incorrect email or password.",
		"auth/user-not-found": "No user found with this email.",
		"permission-denied": "Firestore permission denied. Please publish the latest Firestore rules."
	};

	return map[error.code] || "Request failed. Please try again.";
}

export async function ensureUserProfile(user, fullNameOverride = "") {
	if (!user) {
		return;
	}

	const fullName = fullNameOverride || user.displayName || "";
	const payload = {
		email: user.email || "",
		updatedAt: serverTimestamp()
	};

	if (fullName) {
		payload.fullName = fullName;
	}

	await setDoc(doc(db, "users", user.uid), payload, { merge: true });
}

function initRegister() {
	const registerForm = document.getElementById("registerForm");
	if (!registerForm) {
		return;
	}

	registerForm.addEventListener("submit", async (event) => {
		event.preventDefault();
		const fullName = registerForm.fullName.value.trim();
		const email = registerForm.email.value.trim();
		const password = registerForm.password.value.trim();
		const confirmPassword = registerForm.confirmPassword.value.trim();

		if (!fullName) {
			setMessage("Please enter your full name.", true);
			return;
		}

		if (password !== confirmPassword) {
			setMessage("Password and confirm password do not match.", true);
			return;
		}

		try {
			const userCredential = await createUserWithEmailAndPassword(auth, email, password);
			await updateProfile(userCredential.user, { displayName: fullName });
			await ensureUserProfile(userCredential.user, fullName);

			// Force user to login manually after registration.
			await signOut(auth);
			window.location.href = "login.html?registered=1";
		} catch (error) {
			setMessage(formatFirebaseError(error), true);
		}
	});
}

function initLogin() {
	const loginForm = document.getElementById("loginForm");
	if (!loginForm) {
		return;
	}

	const params = new URLSearchParams(window.location.search);
	if (params.get("registered") === "1") {
		setMessage("Registration successful. Please login.");
	}

	loginForm.addEventListener("submit", async (event) => {
		event.preventDefault();
		const email = loginForm.email.value.trim();
		const password = loginForm.password.value.trim();

		try {
			const userCredential = await signInWithEmailAndPassword(auth, email, password);
			await ensureUserProfile(userCredential.user);
			setMessage("Login successful. Redirecting to dashboard...");
			window.location.href = "dashboard.html";
		} catch (error) {
			setMessage(formatFirebaseError(error), true);
		}
	});
}

export function attachLogoutHandler(buttonId = "logoutBtn") {
	const logoutBtn = document.getElementById(buttonId);
	if (!logoutBtn) {
		return;
	}

	logoutBtn.addEventListener("click", async () => {
		try {
			await signOut(auth);
			window.location.href = "login.html";
		} catch (error) {
			setMessage(formatFirebaseError(error), true);
		}
	});
}

onAuthStateChanged(auth, async (user) => {
	if (!user) {
		return;
	}

	if (page !== "login" && page !== "register") {
		return;
	}

	if (page === "login" || page === "register") {
		window.location.href = "dashboard.html";
	}
});

if (page === "register") {
	initRegister();
}

if (page === "login") {
	initLogin();
}
