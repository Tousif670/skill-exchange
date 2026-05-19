import { updateProfile } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { auth, db } from "../firebase/config.js";

let currentUser = null;
let profileFormEl = null;
let profileMessageEl = null;
let profileSummaryEl = null;
let profileSkillsEl = null;
let profileRequestsEl = null;
let profileQuickIconEl = null;
let profileEventsBound = false;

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

function setProfileQuickIcon(name, email = "") {
  if (!profileQuickIconEl) {
    return;
  }

  const fallback = (email || "P").slice(0, 1).toUpperCase() || "P";
  profileQuickIconEl.textContent = getInitialsFromName(name, fallback);
}

function setProfileMessage(message, isError = false) {
  if (!profileMessageEl) {
    return;
  }

  profileMessageEl.textContent = message;
  profileMessageEl.classList.toggle("error", isError);
}

function safeText(value, fallback = "Not set") {
  return String(value || "").trim() || fallback;
}

function renderProfileSummary(profileData) {
  if (!profileSummaryEl || !currentUser) {
    return;
  }

  const fullName = safeText(profileData.fullName || currentUser.displayName, "No name");
  const email = safeText(profileData.email || currentUser.email, "No email");
  const phone = safeText(profileData.phone);
  const location = safeText(profileData.location);
  const bio = safeText(profileData.bio);

  profileSummaryEl.innerHTML = `
    <div class="profile-summary-grid">
      <p><strong>Full Name:</strong> ${fullName}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Phone:</strong> ${phone}</p>
      <p><strong>Location:</strong> ${location}</p>
      <p class="profile-bio"><strong>About:</strong> ${bio}</p>
    </div>
  `;

  setProfileQuickIcon(fullName, email);
}

function fillProfileForm(profileData) {
  if (!profileFormEl || !currentUser) {
    return;
  }

  profileFormEl.fullName.value = profileData.fullName || currentUser.displayName || "";
  profileFormEl.email.value = profileData.email || currentUser.email || "";
  profileFormEl.phone.value = profileData.phone || "";
  profileFormEl.location.value = profileData.location || "";
  profileFormEl.bio.value = profileData.bio || "";
}

function skillTemplate(skill) {
  return `
    <article class="profile-item-card">
      <h4>${skill.skillName || "Unknown skill"}</h4>
      <p><strong>Type:</strong> ${skill.type || "N/A"}</p>
    </article>
  `;
}

function requestTemplate(request) {
  return `
    <article class="profile-item-card">
      <h4>${request.skill || "Unknown skill"}</h4>
      <p><strong>Requested To:</strong> ${request.receiverName || request.receiverEmail || "Unknown user"}</p>
      <p><strong>Status:</strong> ${request.status || "pending"}</p>
    </article>
  `;
}

async function loadProfileSkills() {
  if (!currentUser || !profileSkillsEl) {
    return;
  }

  profileSkillsEl.innerHTML = "<p>Loading your skills...</p>";

  try {
    const q = query(collection(db, "skills"), where("userId", "==", currentUser.uid));
    const snap = await getDocs(q);

    if (snap.empty) {
      profileSkillsEl.innerHTML = "<p>You have not added any skills yet.</p>";
      return;
    }

    profileSkillsEl.innerHTML = snap.docs
      .map((skillDoc) => skillTemplate(skillDoc.data()))
      .join("");
  } catch (error) {
    profileSkillsEl.innerHTML = "<p>Unable to load profile skills right now.</p>";
  }
}

async function loadProfileRequests() {
  if (!currentUser || !profileRequestsEl) {
    return;
  }

  profileRequestsEl.innerHTML = "<p>Loading your requests...</p>";

  try {
    const q = query(collection(db, "requests"), where("senderId", "==", currentUser.uid));
    const snap = await getDocs(q);

    if (snap.empty) {
      profileRequestsEl.innerHTML = "<p>You have not requested any skills yet.</p>";
      return;
    }

    profileRequestsEl.innerHTML = snap.docs
      .map((requestDoc) => requestTemplate(requestDoc.data()))
      .join("");
  } catch (error) {
    profileRequestsEl.innerHTML = "<p>Unable to load profile requests right now.</p>";
  }
}

async function loadProfileDetails() {
  if (!currentUser) {
    return;
  }

  setProfileMessage("");

  try {
    const userRef = doc(db, "users", currentUser.uid);
    const userSnap = await getDoc(userRef);
    const profileData = userSnap.exists() ? userSnap.data() : {};

    renderProfileSummary(profileData);
    fillProfileForm(profileData);
  } catch (error) {
    setProfileMessage("Unable to load profile right now.", true);
  }
}

function bindProfileFormEvents() {
  if (!profileFormEl || profileEventsBound) {
    return;
  }

  profileFormEl.addEventListener("submit", async (event) => {
    event.preventDefault();

    const fullName = profileFormEl.fullName.value.trim();
    const email = currentUser.email || profileFormEl.email.value.trim();
    const phone = profileFormEl.phone.value.trim();
    const location = profileFormEl.location.value.trim();
    const bio = profileFormEl.bio.value.trim();

    if (!fullName) {
      setProfileMessage("Full name is required.", true);
      return;
    }

    try {
      await setDoc(doc(db, "users", currentUser.uid), {
        fullName,
        email,
        phone,
        location,
        bio,
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: fullName });
      }

      renderProfileSummary({
        fullName,
        email,
        phone,
        location,
        bio
      });
      setProfileQuickIcon(fullName, email);
      setProfileMessage("Profile updated successfully.");
    } catch (error) {
      setProfileMessage("Unable to update profile right now.", true);
    }
  });

  profileEventsBound = true;
}

export async function initProfile(user) {
  currentUser = user;
  profileFormEl = document.getElementById("profileForm");
  profileMessageEl = document.getElementById("profileMessage");
  profileSummaryEl = document.getElementById("profileSummary");
  profileSkillsEl = document.getElementById("profileSkillsList");
  profileRequestsEl = document.getElementById("profileRequestsList");
  profileQuickIconEl = document.getElementById("profileQuickIcon");

  bindProfileFormEvents();

  await Promise.all([
    loadProfileDetails(),
    loadProfileSkills(),
    loadProfileRequests()
  ]);
}
