// Connects the page to Firebase (Google sign-in + Firestore). No build step needed.
import { firebaseConfig, ADMIN_EMAILS } from "./config.js";

const B = "https://www.gstatic.com/firebasejs/10.14.1/";
const configured = !!(firebaseConfig && firebaseConfig.apiKey && !/YOUR_/.test(firebaseConfig.apiKey));
const palette = ["#3a86ff", "#ff6b6b", "#2ecc71", "#f5c542", "#b980ff", "#ff9f43", "#18c7c7"];
const colorFor = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return palette[h % palette.length]; };
const isAdmin = (u) => !!(u && u.email && ADMIN_EMAILS.some((e) => e.toLowerCase() === u.email.toLowerCase()));

const ready = (async () => {
  if (!configured) return null;
  const [app, auth, fs] = await Promise.all([
    import(B + "firebase-app.js"), import(B + "firebase-auth.js"), import(B + "firebase-firestore.js"),
  ]);
  const a = app.initializeApp(firebaseConfig), au = auth.getAuth(a), store = fs.getFirestore(a);
  const cur = await new Promise((res) => auth.onAuthStateChanged(au, (u) => res(u)));
  // When someone signs in or out, reload so the whole page reflects it.
  auth.onAuthStateChanged(au, (u) => { if ((u && u.uid) !== (cur && cur.uid)) location.reload(); });
  if (cur) { try { await fs.setDoc(fs.doc(store, "users/" + cur.uid), { name: cur.displayName || "Player", photo: cur.photoURL || "" }, { merge: true }); } catch (e) { /* rules not set yet */ } }
  return { auth, fs, au, store, cur };
})();

const db = {
  collection: (c) => ({
    onSnapshot: (cb) => { ready.then((r) => r.fs.onSnapshot(r.fs.collection(r.store, c),
      (s) => cb({ docs: s.docs.map((d) => ({ id: d.id, data: () => d.data() })) }),
      (e) => console.error("Database error on " + c, e))); },
    add: async (d) => { const r = await ready; return r.fs.addDoc(r.fs.collection(r.store, c), d); },
  }),
  doc: (p) => ({
    set: async (d) => { const r = await ready; return r.fs.setDoc(r.fs.doc(r.store, p), d); },
    update: async (d) => { const r = await ready; return r.fs.updateDoc(r.fs.doc(r.store, p), d); },
    delete: async () => { const r = await ready; return r.fs.deleteDoc(r.fs.doc(r.store, p)); },
  }),
};

const user = {
  me: async () => { const r = await ready, u = r && r.cur; return { id: u ? u.uid : null, name: u ? (u.displayName || "Player") : "", avatarUrl: (u && u.photoURL) || "", color: u ? colorFor(u.uid) : "#6b7a90", isOwner: isAdmin(u), canEdit: isAdmin(u) }; },
  id: async () => { const r = await ready; return r && r.cur ? r.cur.uid : null; },
  canEdit: async () => { const r = await ready; return isAdmin(r && r.cur); },
  profiles: async (ids) => { const r = await ready, out = {};
    await Promise.all(ids.filter(Boolean).map(async (id) => { try { const s = await r.fs.getDoc(r.fs.doc(r.store, "users/" + id)); out[id] = { id, name: s.exists() ? (s.data().name || "Player") : "Player" }; } catch (e) { out[id] = { id, name: "Player" }; } }));
    return out; },
};

// The page was built against this small interface.
window.claude = { use: async (n) => { if (!configured) throw new Error("Firebase is not configured yet"); await ready; return n === "db" ? db : user; } };
window.FW = {
  signIn: async () => { const r = await ready; if (!r) throw new Error("Firebase is not configured yet"); await r.auth.signInWithPopup(r.au, new r.auth.GoogleAuthProvider()); },
  signOut: async () => { const r = await ready; if (r) await r.auth.signOut(r.au); },
};
