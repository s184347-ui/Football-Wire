// Firebase connection for FootballWire: Google sign-in, Firestore profiles, predictions and community features.
import { firebaseConfig, ADMIN_EMAILS, FIXTURE_FEED_URL } from "./config.js";

const B = "https://www.gstatic.com/firebasejs/10.14.1/";
const configured = !!(firebaseConfig && firebaseConfig.apiKey && !/YOUR_/.test(firebaseConfig.apiKey));
const palette = ["#3a86ff", "#ff6b6b", "#2ecc71", "#f5c542", "#b980ff", "#ff9f43", "#18c7c7"];
const colorFor = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return palette[h % palette.length]; };
const isAdmin = (u) => !!(u && u.email && u.emailVerified && ADMIN_EMAILS.some((e) => e.toLowerCase() === u.email.toLowerCase()));

const ready = (async () => {
  if (!configured) return null;
  const [app, auth, fs, storageApi] = await Promise.all([
    import(B + "firebase-app.js"), import(B + "firebase-auth.js"), import(B + "firebase-firestore.js"), import(B + "firebase-storage.js"),
  ]);
  const a = app.initializeApp(firebaseConfig), au = auth.getAuth(a), store = fs.getFirestore(a), storage = storageApi.getStorage(a);
  const cur = await new Promise((res) => auth.onAuthStateChanged(au, (u) => res(u)));
  auth.onAuthStateChanged(au, (u) => { if ((u && u.uid) !== (cur && cur.uid)) location.reload(); });
  if (cur) {
    try {
      const profileRef = fs.doc(store, "users/" + cur.uid);
      const existing = await fs.getDoc(profileRef);
      const base = { name: cur.displayName || "Player", photo: cur.photoURL || "" };
      if (!existing.exists() || !existing.data().createdAt) base.createdAt = Date.now();
      base.accountId = cur.uid;
      await fs.setDoc(profileRef, base, { merge: true });
    } catch (e) { /* profile can still load if rules are not deployed */ }
  }
  return { auth, fs, au, store, storage, storageApi, cur };
})();

const snapShape = (s) => ({ docs: s.docs.map((d) => ({ id: d.id, data: () => d.data() })) });
const db = {
  collection: (c) => ({
    onSnapshot: (cb) => { ready.then((r) => r.fs.onSnapshot(r.fs.collection(r.store, c), (s) => cb(snapShape(s)), (e) => console.error("Database error on " + c, e))); },
    add: async (d) => { const r = await ready; return r.fs.addDoc(r.fs.collection(r.store, c), d); },
  }),
  doc: (p) => ({
    set: async (d) => { const r = await ready; return r.fs.setDoc(r.fs.doc(r.store, p), d); },
    update: async (d) => { const r = await ready; return r.fs.updateDoc(r.fs.doc(r.store, p), d); },
    delete: async () => { const r = await ready; return r.fs.deleteDoc(r.fs.doc(r.store, p)); },
  }),
  watchUsers: async (cb) => {
    const r = await ready;
    return r.fs.onSnapshot(r.fs.collection(r.store, "users"), (s) => cb(snapShape(s)), (e) => console.error("Public profiles unavailable", e));
  },
  watchActivity: async (cb) => {
    const r = await ready;
    const q = r.fs.query(r.fs.collection(r.store, "activity"), r.fs.orderBy("createdAt", "desc"), r.fs.limit(60));
    return r.fs.onSnapshot(q, (s) => cb(snapShape(s)), (e) => console.error("Activity feed unavailable", e));
  },
  watchPlatform: async (cb) => {
    const r = await ready;
    return r.fs.onSnapshot(r.fs.doc(r.store, "platform/settings"), (s) => cb(s.exists() ? s.data() : {}), (e) => console.error("Platform settings unavailable", e));
  },
  watchBroadcasts: async (cb) => {
    const r = await ready;
    const q = r.fs.query(r.fs.collection(r.store, "broadcasts"), r.fs.orderBy("createdAt", "desc"), r.fs.limit(30));
    return r.fs.onSnapshot(q, (s) => cb(snapShape(s)), (e) => console.error("Broadcasts unavailable", e));
  },
  sendBroadcast: async ({ title, message }) => {
    const r = await ready; if (!isAdmin(r && r.cur)) throw new Error("Owner access required");
    const cleanTitle = String(title || "").trim().slice(0, 80), cleanMessage = String(message || "").trim().slice(0, 1000);
    if (!cleanTitle || !cleanMessage) throw new Error("Enter a title and message");
    return r.fs.addDoc(r.fs.collection(r.store, "broadcasts"), { title: cleanTitle, message: cleanMessage, createdAt: Date.now(), authorId: r.cur.uid, authorName: r.cur.displayName || "FootballWire Owner" });
  },
  setMaintenance: async (enabled, message) => {
    const r = await ready; if (!isAdmin(r && r.cur)) throw new Error("Owner access required");
    return r.fs.setDoc(r.fs.doc(r.store, "platform/settings"), { maintenance: !!enabled, maintenanceMessage: String(message || "Application is under maintenance. Please check back soon.").trim().slice(0, 240), updatedAt: Date.now(), updatedBy: r.cur.uid }, { merge: true });
  },
  watchMyLeagues: async (uid, cb) => {
    const r = await ready;
    const q = r.fs.query(r.fs.collection(r.store, "leagues"), r.fs.where("members", "array-contains", uid));
    return r.fs.onSnapshot(q, (s) => cb(snapShape(s)), (e) => console.error("Private leagues unavailable", e));
  },
  createLeague: async ({ name, uid, ownerName }) => {
    const r = await ready;
    if (!r || !r.cur || r.cur.uid !== uid) throw new Error("Sign in required");
    const clean = String(name || "").trim().slice(0, 32);
    if (clean.length < 3) throw new Error("League name must be at least 3 characters");
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    const ref = r.fs.doc(r.fs.collection(r.store, "leagues"));
    await r.fs.setDoc(ref, { name: clean, ownerId: uid, ownerName: String(ownerName || "Player").slice(0, 28), members: [uid], inviteCode: code, createdAt: Date.now() });
    await r.fs.setDoc(r.fs.doc(r.store, "leagueInvites/" + code), { leagueId: ref.id, ownerId: uid, createdAt: Date.now() });
    return { id: ref.id, code };
  },
  joinLeague: async ({ code, uid }) => {
    const r = await ready;
    if (!r || !r.cur || r.cur.uid !== uid) throw new Error("Sign in required");
    const clean = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length !== 8) throw new Error("Enter the 8-character invite code");
    const invite = await r.fs.getDoc(r.fs.doc(r.store, "leagueInvites/" + clean));
    if (!invite.exists()) throw new Error("That invite code was not found");
    const leagueId = invite.data().leagueId;
    const ref = r.fs.doc(r.store, "leagues/" + leagueId);
    await r.fs.runTransaction(r.store, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("This league no longer exists");
      const data = snap.data();
      if (data.inviteCode !== clean) throw new Error("This invite code is no longer valid");
      if ((data.members || []).includes(uid)) return;
      if ((data.members || []).length >= 50) throw new Error("This league is full (50 members)");
      tx.update(ref, { members: r.fs.arrayUnion(uid) });
    });
    return { id: leagueId };
  },
  leaveLeague: async ({ leagueId, uid }) => {
    const r = await ready;
    if (!r || !r.cur || r.cur.uid !== uid) throw new Error("Sign in required");
    const ref = r.fs.doc(r.store, "leagues/" + leagueId);
    const snap = await r.fs.getDoc(ref);
    if (!snap.exists()) return;
    if (snap.data().ownerId === uid) throw new Error("The league owner cannot leave. Delete or transfer the league first.");
    await r.fs.updateDoc(ref, { members: r.fs.arrayRemove(uid) });
  },
  deleteLeague: async ({ leagueId, uid }) => {
    const r = await ready;
    if (!r || !r.cur || r.cur.uid !== uid) throw new Error("Sign in required");
    const ref = r.fs.doc(r.store, "leagues/" + leagueId);
    const snap = await r.fs.getDoc(ref);
    if (!snap.exists()) return;
    const league = snap.data();
    if (league.ownerId !== uid) throw new Error("Only the league owner can delete this league");
    const batch = r.fs.writeBatch(r.store);
    batch.delete(ref);
    if (league.inviteCode) batch.delete(r.fs.doc(r.store, "leagueInvites/" + league.inviteCode));
    await batch.commit();
  },
};

const user = {
  me: async () => {
    const r = await ready, u = r && r.cur;
    if (!u) return { id: null, name: "", avatarUrl: "", color: "#6b7a90" };
    let saved = {};
    try { const snap = await r.fs.getDoc(r.fs.doc(r.store, "users/" + u.uid)); if (snap.exists()) saved = snap.data(); } catch (e) {}
    return {
      id: u.uid, accountId: saved.accountId || u.uid, name: saved.name || u.displayName || "Player", favoriteClub: saved.favoriteClub || "",
      bio: saved.bio || "", avatarUrl: saved.profilePhotoUrl || (u && u.photoURL) || "",
      color: colorFor(u.uid), isOwner: isAdmin(u), canEdit: isAdmin(u),
      createdAt: saved.createdAt || null, dailyQuiz: saved.dailyQuiz || null, quizPoints: Number(saved.quizPoints) || 0,
    };
  },
  saveProfile: async (profile) => {
    const r = await ready, u = r && r.cur;
    if (!u) throw new Error("Sign in required");
    const name = String(profile.name || "").trim().slice(0, 28);
    if (!name) throw new Error("A display name is required");
    const favoriteClub = String(profile.favoriteClub || "").trim().slice(0, 36);
    const bio = String(profile.bio || "").trim().slice(0, 140);
    await r.fs.setDoc(r.fs.doc(r.store, "users/" + u.uid), { name, favoriteClub, bio }, { merge: true });
    return { name, favoriteClub, bio };
  },
  uploadPhoto: async (file) => {
    const r = await ready, u = r && r.cur;
    if (!u) throw new Error("Sign in required");
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG or WebP image");
    if (file.size > 5 * 1024 * 1024) throw new Error("Photo must be 5 MB or smaller");
    const path = "profilePhotos/" + u.uid + "/avatar";
    const photoRef = r.storageApi.ref(r.storage, path);
    await r.storageApi.uploadBytes(photoRef, file, { contentType: file.type, cacheControl: "public,max-age=3600" });
    const url = await r.storageApi.getDownloadURL(photoRef);
    await r.fs.setDoc(r.fs.doc(r.store, "users/" + u.uid), { profilePhotoUrl: url }, { merge: true });
    return url;
  },
  saveQuiz: async (quiz) => {
    const r = await ready, u = r && r.cur;
    if (!u) throw new Error("Sign in required");
    const date = String(quiz.date || "").slice(0, 10);
    const answer = Math.max(0, Math.min(10, Number(quiz.answer) || 0));
    const correct = !!quiz.correct;
    const ref = r.fs.doc(r.store, "users/" + u.uid);
    let total = 0;
    await r.fs.runTransaction(r.store, async (tx) => {
      const snap = await tx.get(ref), current = snap.exists() ? snap.data() : {};
      if (current.dailyQuiz && current.dailyQuiz.date === date) throw new Error("You already completed today's quiz");
      total = (Number(current.quizPoints) || 0) + (correct ? 5 : 0);
      tx.set(ref, { dailyQuiz: { date, answer, correct, points: correct ? 5 : 0, completedAt: Date.now() }, quizPoints: total }, { merge: true });
    });
    return { date, answer, correct, quizPoints: total };
  },
  id: async () => { const r = await ready; return r && r.cur ? r.cur.uid : null; },
  canEdit: async () => { const r = await ready; return isAdmin(r && r.cur); },
  profiles: async (ids) => {
    const r = await ready, out = {};
    await Promise.all([...new Set(ids.filter(Boolean))].map(async (id) => {
      try { const s = await r.fs.getDoc(r.fs.doc(r.store, "users/" + id)); const d = s.exists() ? s.data() : {};
        out[id] = { id, name: d.name || "Player", favoriteClub: d.favoriteClub || "", bio: d.bio || "", avatarUrl: d.profilePhotoUrl || "", createdAt: d.createdAt || null };
      } catch (e) { out[id] = { id, name: "Player" }; }
    }));
    return out;
  },
};

window.claude = { use: async (n) => { if (!configured) throw new Error("Firebase is not configured yet"); await ready; return n === "db" ? db : user; } };
window.FW = {
  hasFixtureFeed: !!(FIXTURE_FEED_URL && /^https:\/\//i.test(FIXTURE_FEED_URL)),
  getFixtureFeed: async () => {
    if (!FIXTURE_FEED_URL) return null;
    const response = await fetch(FIXTURE_FEED_URL, { cache: "no-store" });
    if (!response.ok) throw new Error("Fixture feed returned HTTP " + response.status);
    return response.json();
  },
  signIn: async () => { const r = await ready; if (!r) throw new Error("Firebase is not configured yet"); await r.auth.signInWithPopup(r.au, new r.auth.GoogleAuthProvider()); },
  signOut: async () => { const r = await ready; if (r) await r.auth.signOut(r.au); },
};
