import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { db } from "../firebase/config.js";

let currentUser = null;
let notificationsListEl = null;
let unreadCountEl = null;
let unsubscribeNotifications = null;

function notificationTemplate(notification) {
  const createdAt = notification.createdAt?.toDate ? notification.createdAt.toDate() : null;
  const timeLabel = createdAt
    ? createdAt.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
    : "Just now";

  return `
    <article class="notification-card ${notification.read ? "is-read" : "is-unread"}">
      <div class="notification-card__header">
        <h3>${notification.title}</h3>
        <span class="notification-time">${timeLabel}</span>
      </div>
      <p>${notification.body}</p>
    </article>
  `;
}

async function markAllNotificationsRead() {
  if (!currentUser) {
    return;
  }

  const q = query(
    collection(db, "notifications"),
    where("userId", "==", currentUser.uid),
    where("read", "==", false)
  );
  const snap = await getDocs(q);

  await Promise.all(
    snap.docs.map((notificationDoc) =>
      updateDoc(doc(db, "notifications", notificationDoc.id), {
        read: true,
        readAt: serverTimestamp()
      })
    )
  );
}

function updateUnreadBadge(notifications) {
  if (!unreadCountEl) {
    return;
  }

  const unreadCount = notifications.filter((notification) => !notification.read).length;
  unreadCountEl.textContent = unreadCount > 0 ? String(unreadCount) : "";
  unreadCountEl.classList.toggle("hidden", unreadCount === 0);
}

function renderNotifications(notifications) {
  if (!notificationsListEl) {
    return;
  }

  if (!notifications.length) {
    notificationsListEl.innerHTML = "<p>No notifications yet.</p>";
    updateUnreadBadge([]);
    return;
  }

  notificationsListEl.innerHTML = notifications.map(notificationTemplate).join("");
  updateUnreadBadge(notifications);
}

export async function createNotification(payload) {
  await addDoc(collection(db, "notifications"), {
    userId: payload.userId,
    type: payload.type,
    title: payload.title,
    body: payload.body,
    requestId: payload.requestId || "",
    relatedUserId: payload.relatedUserId || "",
    read: false,
    createdAt: serverTimestamp()
  });
}

export function initNotifications(user) {
  currentUser = user;
  notificationsListEl = document.getElementById("notificationsList");
  unreadCountEl = document.getElementById("notificationCount");

  if (notificationsListEl) {
    notificationsListEl.innerHTML = "<p>Loading notifications...</p>";
  }

  if (unsubscribeNotifications) {
    unsubscribeNotifications();
  }

  const q = query(
    collection(db, "notifications"),
    where("userId", "==", user.uid)
  );

  unsubscribeNotifications = onSnapshot(q, (snapshot) => {
    const notifications = snapshot.docs
      .map((notificationDoc) => ({
        id: notificationDoc.id,
        ...notificationDoc.data()
      }))
      .sort((a, b) => {
        const aTime = a.createdAt?.seconds || 0;
        const bTime = b.createdAt?.seconds || 0;
        return bTime - aTime;
      });

    renderNotifications(notifications);
  }, (error) => {
    if (notificationsListEl) {
      notificationsListEl.innerHTML = "<p>Unable to load notifications right now.</p>";
    }
  });
}

export function bindNotificationActions() {
  const notificationButton = document.getElementById("notificationBtn");
  const notificationsSection = document.getElementById("notificationsSection");

  if (!notificationButton || !notificationsSection) {
    return;
  }

  notificationButton.addEventListener("click", async () => {
    notificationsSection.classList.remove("hidden");
    await markAllNotificationsRead();
  });
}
