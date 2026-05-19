import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { auth } from "../firebase/config.js";

// If user is already logged in, send them to dashboard from homepage.
onAuthStateChanged(auth, (user) => {
	if (user) {
		window.location.href = "dashboard.html";
	}
});
