// Firebase web app settings. These are safe to publish: your database rules protect the data.
export const firebaseConfig = {
  apiKey: "AIzaSyAcPafqlilZZW95WUZcqOm8nDPV6kVIS54",
  authDomain: "football-db357.firebaseapp.com",
  projectId: "football-db357",
  storageBucket: "football-db357.firebasestorage.app",
  messagingSenderId: "557949964655",
  appId: "1:557949964655:web:91ed0797d97762f734d89a",
  measurementId: "G-7C2EG0NJ78"
};

// The Google account allowed to enter results and add fixtures.
// Must match the email in your Firestore rules.
export const ADMIN_EMAILS = ["rosariorios736@gmail.com"];

// Optional public URL of the secure schedule proxy (for example a deployed Cloudflare Worker).
// The Worker defaults to PL, PD, BL1, SA, FL1, MLS, CL, EL and ECL.
// Keep provider API tokens on the server, never in this file.
export const FIXTURE_FEED_URL = "";
