import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
	doc,
	getDoc
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { auth, db } from "../firebase/config.js";
import { attachLogoutHandler, ensureUserProfile } from "./auth.js";
import { initSkills } from "./skills.js";
import { initRequests } from "./requests.js";
import { bindNotificationActions, initNotifications } from "./notifications.js";
import { initProfile } from "./profile.js";

const userFullNameEl = document.getElementById("userFullName");
const userEmailTextEl = document.getElementById("userEmailText");
const profileQuickIconEl = document.getElementById("profileQuickIcon");
const dashboardLoadingEl = document.getElementById("dashboardLoading");
const dashboardMainEl = document.getElementById("dashboardMain");
const navButtons = document.querySelectorAll(".nav-btn");
const sections = document.querySelectorAll(".dash-section");

let currentUser = null;
let skillsLoaded = false;
let requestsLoaded = false;
let notificationsLoaded = false;
let profileLoaded = false;

function getInitialsFromName(name, fallback = "P") {
	const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
	if (!parts.length) {
		return fallback;
	}

	if (parts.length === 1) {
		return parts[0].slice(0, 1).toUpperCase();
	}

	return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function setHeaderProfileInitials(name, email = "") {
	if (!profileQuickIconEl) {
		return;
	}

	const fallback = (email || "P").slice(0, 1).toUpperCase() || "P";
	profileQuickIconEl.textContent = getInitialsFromName(name, fallback);
}

function showSection(sectionId) {
	sections.forEach((section) => {
		section.classList.toggle("hidden", section.id !== sectionId);
	});

	navButtons.forEach((button) => {
		const active = button.dataset.section === sectionId;
		button.classList.toggle("is-active", active);
	});
}

function showDashboard() {
	if (dashboardLoadingEl) {
		dashboardLoadingEl.classList.add("hidden");
	}

	if (dashboardMainEl) {
		dashboardMainEl.classList.remove("hidden");
	}
}

async function loadSectionData(sectionId) {
	if (!currentUser) {
		return;
	}

	if (sectionId === "viewSkillsSection" && !skillsLoaded) {
		skillsLoaded = true;
		initSkills(currentUser);
	}

	if (sectionId === "requestsSection" && !requestsLoaded) {
		requestsLoaded = true;
		initRequests(currentUser);
	}

	if (sectionId === "notificationsSection" && !notificationsLoaded) {
		notificationsLoaded = true;
		initNotifications(currentUser);
	}

	if (sectionId === "profileSection" && !profileLoaded) {
		profileLoaded = true;
		initProfile(currentUser);
	}
}

navButtons.forEach((button) => {
	button.addEventListener("click", () => {
		const sectionId = button.dataset.section;
		showSection(sectionId);
		loadSectionData(sectionId);
	});
});

attachLogoutHandler();
bindNotificationActions();

onAuthStateChanged(auth, async (user) => {
	if (!user) {
		window.location.href = "login.html";
		return;
	}

	currentUser = user;
	if (dashboardLoadingEl) {
		dashboardLoadingEl.classList.remove("hidden");
	}
	if (dashboardMainEl) {
		dashboardMainEl.classList.add("hidden");
	}

	try {
		const userDocPromise = getDoc(doc(db, "users", user.uid));
		const userDoc = await userDocPromise;

		if (!userDoc.exists()) {
			await ensureUserProfile(user);
		}

		const profileData = userDoc.exists() ? userDoc.data() : null;
		const nameToShow = profileData?.fullName || user.displayName || "";

		userFullNameEl.textContent = nameToShow || "No name found";
		userEmailTextEl.textContent = user.email || "";
		setHeaderProfileInitials(nameToShow, user.email || "");
	} catch (error) {
		userFullNameEl.textContent = user.displayName || "No name found";
		userEmailTextEl.textContent = user.email || "";
		setHeaderProfileInitials(user.displayName || "", user.email || "");
	}

	showDashboard();
	loadSectionData("notificationsSection");
});
