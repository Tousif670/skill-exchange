import {
	addDoc,
	collection,
	doc,
	getDoc,
	getDocs,
	onSnapshot,
	query,
	serverTimestamp,
	updateDoc,
	where
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { db } from "../firebase/config.js";
import { createNotification } from "./notifications.js";

let currentUser = null;
let incomingRequestsEl = null;
let outgoingRequestsEl = null;
let requestsSectionEl = null;
const requestLookup = new Map();
const chatUnsubscribers = new Map();
let requestEventsBound = false;

function requestCardTemplate(request, isIncoming) {
	const status = request.status || "pending";
	const canRespond = status === "pending";
	const otherUserName = isIncoming
		? (request.senderName || request.senderEmail || "Unknown user")
		: (request.receiverName || request.receiverEmail || "Unknown user");

	const actionButtons = canRespond
		&& isIncoming
		? `
			<div class="request-actions">
				<button class="btn btn-primary update-request-btn" data-id="${request.id}" data-status="accepted" type="button">Accept</button>
				<button class="btn btn-danger update-request-btn" data-id="${request.id}" data-status="rejected" type="button">Reject</button>
			</div>
		`
		: "";

	const chatBlock = status === "accepted"
		? `
			<div class="chat-wrapper">
				<button class="btn btn-ghost toggle-chat-btn" data-request-id="${request.id}" type="button">Open Chat</button>
				<div class="chat-panel hidden" data-chat-panel-for="${request.id}">
					<div class="chat-messages" data-chat-list-for="${request.id}"></div>
					<form class="chat-form" data-request-id="${request.id}">
						<input class="chat-input" name="message" type="text" placeholder="Type your message" required />
						<button class="btn btn-primary" type="submit">Send</button>
					</form>
				</div>
			</div>
		`
		: "";

	return `
		<article class="request-card">
			<h3>${request.skill}</h3>
			<p><strong>${isIncoming ? "From" : "To"}:</strong> ${otherUserName}</p>
			<p><strong>Status:</strong> ${status}</p>
			${actionButtons}
			${chatBlock}
		</article>
	`;
}

function renderRequestList(containerEl, requests, isIncoming) {
	if (!containerEl) {
		return;
	}

	if (!requests.length) {
		containerEl.innerHTML = `<p>${isIncoming ? "No incoming requests yet." : "No sent requests yet."}</p>`;
		return;
	}

	containerEl.innerHTML = requests.map((request) => requestCardTemplate(request, isIncoming)).join("");
}

function messageTemplate(message) {
	const mine = message.senderId === currentUser.uid;
	const sender = mine ? "You" : (message.senderName || "User");
	return `
		<div class="chat-message ${mine ? "mine" : ""}">
			<p><strong>${sender}:</strong> ${message.text}</p>
		</div>
	`;
}

function renderMessages(listEl, messages) {
	if (!messages.length) {
		listEl.innerHTML = "<p>No messages yet. Start the conversation.</p>";
		return;
	}

	listEl.innerHTML = messages.map(messageTemplate).join("");
	listEl.scrollTop = listEl.scrollHeight;
}

function stopChatListener(requestId) {
	const unsubscribe = chatUnsubscribers.get(requestId);
	if (!unsubscribe) {
		return;
	}

	unsubscribe();
	chatUnsubscribers.delete(requestId);
}

function stopAllChatListeners() {
	chatUnsubscribers.forEach((unsubscribe) => unsubscribe());
	chatUnsubscribers.clear();
}

function startChatListener(requestId) {
	const listEl = requestsSectionEl?.querySelector(`[data-chat-list-for="${requestId}"]`);
	if (!listEl) {
		return;
	}

	listEl.innerHTML = "<p>Loading messages...</p>";
	stopChatListener(requestId);

	const messagesQuery = query(
		collection(db, "messages"),
		where("requestId", "==", requestId)
	);

	const unsubscribe = onSnapshot(messagesQuery, (snapshot) => {
		const messages = snapshot.docs
			.map((messageDoc) => ({ id: messageDoc.id, ...messageDoc.data() }))
			.sort((a, b) => {
				const aTime = a.createdAt?.seconds || 0;
				const bTime = b.createdAt?.seconds || 0;
				return aTime - bTime;
			});
		renderMessages(listEl, messages);
	}, () => {
		listEl.innerHTML = "<p>Unable to load messages right now.</p>";
	});

	chatUnsubscribers.set(requestId, unsubscribe);
}

async function renderIncomingRequests() {
	if (!currentUser || !incomingRequestsEl || !outgoingRequestsEl) {
		return;
	}

	incomingRequestsEl.innerHTML = "<p>Loading requests...</p>";
	outgoingRequestsEl.innerHTML = "<p>Loading requests...</p>";
	requestLookup.clear();
	stopAllChatListeners();

	try {
		const requestsRef = collection(db, "requests");
		const [incomingSnap, outgoingSnap] = await Promise.all([
			getDocs(query(requestsRef, where("receiverId", "==", currentUser.uid))),
			getDocs(query(requestsRef, where("senderId", "==", currentUser.uid)))
		]);

		const incoming = incomingSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
		const outgoing = outgoingSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));

		incoming.forEach((request) => requestLookup.set(request.id, request));
		outgoing.forEach((request) => requestLookup.set(request.id, request));

		renderRequestList(incomingRequestsEl, incoming, true);
		renderRequestList(outgoingRequestsEl, outgoing, false);
	} catch (error) {
		incomingRequestsEl.innerHTML = "<p>Unable to load requests right now.</p>";
		outgoingRequestsEl.innerHTML = "<p>Unable to load requests right now.</p>";
	}
}

async function updateRequestStatus(requestId, status) {
	const requestRef = doc(db, "requests", requestId);
	const requestSnap = await getDoc(requestRef);
	const requestData = requestSnap.exists() ? requestSnap.data() : null;
	await updateDoc(requestRef, { status });

	if (requestData?.senderId) {
		const isAccepted = status === "accepted";
		await createNotification({
			userId: requestData.senderId,
			type: isAccepted ? "request_accepted" : "request_rejected",
			title: isAccepted ? "Request accepted" : "Request rejected",
			body: isAccepted
				? `${requestData.receiverName || requestData.receiverEmail || "A user"} accepted your request.`
				: `${requestData.receiverName || requestData.receiverEmail || "A user"} rejected your request.`,
			requestId,
			relatedUserId: requestData.receiverId || ""
		});
	}

	await renderIncomingRequests();
}

function bindRequestActions() {
	if (!requestsSectionEl) {
		return;
	}

	requestsSectionEl.addEventListener("click", async (event) => {
		const target = event.target;
		if (!(target instanceof HTMLElement)) {
			return;
		}

		if (target.classList.contains("toggle-chat-btn")) {
			const requestId = target.dataset.requestId;
			if (!requestId) {
				return;
			}

			const chatPanel = requestsSectionEl.querySelector(`[data-chat-panel-for="${requestId}"]`);
			if (!chatPanel) {
				return;
			}

			const opening = chatPanel.classList.contains("hidden");
			chatPanel.classList.toggle("hidden");
			target.textContent = opening ? "Hide Chat" : "Open Chat";

			if (opening) {
				startChatListener(requestId);
			} else {
				stopChatListener(requestId);
			}
			return;
		}

		if (!target.classList.contains("update-request-btn")) {
			return;
		}

		const requestId = target.dataset.id;
		const status = target.dataset.status;

		if (!requestId || !status) {
			return;
		}

		await updateRequestStatus(requestId, status);
	});

	requestsSectionEl.addEventListener("submit", async (event) => {
		const formEl = event.target;
		if (!(formEl instanceof HTMLFormElement) || !formEl.classList.contains("chat-form")) {
			return;
		}

		event.preventDefault();
		const requestId = formEl.dataset.requestId;
		if (!requestId) {
			return;
		}

		const requestData = requestLookup.get(requestId);
		if (!requestData || requestData.status !== "accepted") {
			return;
		}

		const inputEl = formEl.querySelector(".chat-input");
		if (!(inputEl instanceof HTMLInputElement)) {
			return;
		}

		const text = inputEl.value.trim();
		if (!text) {
			return;
		}

		await addDoc(collection(db, "messages"), {
			requestId,
			senderId: currentUser.uid,
			senderName: currentUser.displayName || currentUser.email || "User",
			text,
			participants: [requestData.senderId, requestData.receiverId],
			createdAt: serverTimestamp()
		});

		inputEl.value = "";
	});
}

export async function sendExchangeRequest(payload) {
	try {
		const duplicateQuery = query(
			collection(db, "requests"),
			where("senderId", "==", payload.senderId),
			where("receiverId", "==", payload.receiverId)
		);

		const existing = await getDocs(duplicateQuery);
		const hasPending = existing.docs.some((docSnap) => {
			const request = docSnap.data();
			return request.skill === payload.skill && request.status === "pending";
		});

		if (hasPending) {
			return { ok: false, message: "A pending request for this skill already exists." };
		}

		await addDoc(collection(db, "requests"), {
			senderId: payload.senderId,
			senderName: payload.senderName || payload.senderEmail || "User",
			senderEmail: payload.senderEmail,
			receiverId: payload.receiverId,
			receiverName: payload.receiverName || payload.receiverEmail || "User",
			receiverEmail: payload.receiverEmail,
			skill: payload.skill,
			status: "pending",
			createdAt: serverTimestamp()
		});

		await createNotification({
			userId: payload.receiverId,
			type: "request_received",
			title: "New skill request",
			body: `${payload.senderName || payload.senderEmail || "Someone"} sent a request.`,
			requestId: "",
			relatedUserId: payload.senderId
		});

		return { ok: true, message: "Request sent successfully." };
	} catch (error) {
		return { ok: false, message: "Unable to send request right now." };
	}
}

export function initRequests(user) {
	currentUser = user;
	incomingRequestsEl = document.getElementById("incomingRequests");
	outgoingRequestsEl = document.getElementById("outgoingRequests");
	requestsSectionEl = document.getElementById("requestsSection");
	if (!requestEventsBound) {
		bindRequestActions();
		requestEventsBound = true;
	}
	renderIncomingRequests();
}
