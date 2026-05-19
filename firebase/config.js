import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// Replace these values with your own Firebase project config.
const firebaseConfig = {
    apiKey: "AIzaSyDebZbGShrmu0cuB0CnswfJ8QNq3WJR-4A",
    authDomain: "skillchange-1a53f.firebaseapp.com",
    projectId: "skillchange-1a53f",
    storageBucket: "skillchange-1a53f.firebasestorage.app",
    messagingSenderId: "985719997588",
    appId: "1:985719997588:web:3c7515e7c9fd4f408ce081"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
