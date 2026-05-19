import {
	addDoc,
	collection,
	getDocs,
	orderBy,
	query,
	serverTimestamp,
	where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { db } from "../firebase/config.js";
import { sendExchangeRequest } from "./requests.js";

let currentUser = null;

const addSkillForm = document.getElementById("addSkillForm");
const skillNameInput = document.getElementById("skillName");
const skillTypeInput = document.getElementById("skillType");
const mySkillsList = document.getElementById("mySkillsList");
const searchSkillsForm = document.getElementById("searchSkillsForm");
const searchSkillInput = document.getElementById("searchSkillInput");
const searchResults = document.getElementById("searchResults");
const dashboardMessage = document.getElementById("dashboardMessage");

function setDashboardMessage(message, isError = false) {
	if (!dashboardMessage) {
		return;
	}
	dashboardMessage.textContent = message;
	dashboardMessage.classList.toggle("error", isError);
}

function skillCardTemplate(skill, showAction = false) {
	const skillName = skill.skillName || "Unknown";
	const typeLabel = skill.type === "have" ? "Has Skill" : "Wants To Learn";
	const ownerName = skill.ownerName || skill.ownerEmail || "Unknown user";
	const ownerEmail = skill.ownerEmail || "";

	const actionButton = showAction
		? `<button class="btn btn-primary send-request-btn" data-receiver-id="${skill.userId}" data-receiver-name="${ownerName}" data-receiver-email="${ownerEmail}" data-skill="${skillName}" type="button">Send Request</button>`
		: "";

	return `
		<article class="skill-card">
			<h3>${skillName}</h3>
			<p><strong>Type:</strong> ${typeLabel}</p>
			<p><strong>User:</strong> ${ownerName}</p>
			${actionButton}
		</article>
	`;
}

async function renderMySkills() {
	if (!currentUser || !mySkillsList) {
		return;
	}

	mySkillsList.innerHTML = "<p>Loading your skills...</p>";

	try {
		const skillsRef = collection(db, "skills");
		const q = query(skillsRef, where("userId", "==", currentUser.uid));
		const snap = await getDocs(q);

		if (snap.empty) {
			mySkillsList.innerHTML = "<p>No skills yet. Add your first one.</p>";
			return;
		}

		mySkillsList.innerHTML = snap.docs
			.map((docSnap) => skillCardTemplate({ id: docSnap.id, ...docSnap.data() }))
			.join("");
	} catch (error) {
		mySkillsList.innerHTML = "<p>Unable to load skills right now.</p>";
	}
}

async function addSkill(event) {
	event.preventDefault();
	const skillName = skillNameInput.value.trim();
	const type = skillTypeInput.value;

	if (!skillName) {
		setDashboardMessage("Please enter a skill name.", true);
		return;
	}

	try {
		await addDoc(collection(db, "skills"), {
			userId: currentUser.uid,
			skillName,
			type,
			ownerName: currentUser.displayName || "",
			ownerEmail: currentUser.email || "",
			createdAt: serverTimestamp()
		});

		addSkillForm.reset();
		setDashboardMessage("Skill saved successfully.");
		await renderMySkills();
	} catch (error) {
		setDashboardMessage("Unable to save skill. Please try again.", true);
	}
}

async function searchSkills(event) {
	event.preventDefault();
	const keyword = searchSkillInput.value.trim().toLowerCase();

	if (!keyword) {
		setDashboardMessage("Type a skill to search.", true);
		return;
	}

	const skillsRef = collection(db, "skills");
	const q = query(skillsRef, orderBy("skillName"));
	searchResults.innerHTML = "<p>Searching skills...</p>";

	try {
		const snap = await getDocs(q);

		const filteredSkills = snap.docs
			.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
			.filter((skill) => {
				const sameUser = skill.userId === currentUser.uid;
				const match = String(skill.skillName || "").toLowerCase().includes(keyword);
				return !sameUser && match;
			});

		if (!filteredSkills.length) {
			searchResults.innerHTML = "<p>No matching skills found.</p>";
			return;
		}

		searchResults.innerHTML = filteredSkills
			.map((skill) => skillCardTemplate(skill, true))
			.join("");
	} catch (error) {
		searchResults.innerHTML = "<p>Unable to search skills right now.</p>";
	}
}

function bindRequestButtons() {
	if (!searchResults) {
		return;
	}

	searchResults.addEventListener("click", async (event) => {
		const target = event.target;
		if (!(target instanceof HTMLElement)) {
			return;
		}

		if (!target.classList.contains("send-request-btn")) {
			return;
		}

		const receiverId = target.dataset.receiverId;
		const receiverName = target.dataset.receiverName;
		const receiverEmail = target.dataset.receiverEmail;
		const skill = target.dataset.skill;

		if (!receiverId || !skill) {
			setDashboardMessage("Request data is incomplete.", true);
			return;
		}

		const result = await sendExchangeRequest({
			senderId: currentUser.uid,
			senderName: currentUser.displayName || currentUser.email || "Someone",
			senderEmail: currentUser.email || "",
			receiverId,
			receiverName: receiverName || receiverEmail || "User",
			receiverEmail: receiverEmail || "",
			skill
		});

		setDashboardMessage(result.message, !result.ok);
	});
}

export function initSkills(user) {
	currentUser = user;
	renderMySkills();

	if (addSkillForm) {
		addSkillForm.addEventListener("submit", addSkill);
	}

	if (searchSkillsForm) {
		searchSkillsForm.addEventListener("submit", searchSkills);
	}

	bindRequestButtons();
}
