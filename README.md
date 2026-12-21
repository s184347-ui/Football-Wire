# FootballWire

A football prediction site: predict scores and winners, save your picks, and compete on a leaderboard.
Plain HTML/JS (no build step) + Firebase (Google sign-in and database). Hosted free on GitHub Pages.

## What you need
- A GitHub account (free works)
- A Google account (for Firebase)

## Step 1 — Create the Firebase project (about 5 minutes)
1. Go to https://console.firebase.google.com and click **Add project**. Name it (for example `footballwire`). You can skip Google Analytics.
2. **Build > Authentication > Get started > Sign-in method > Google > Enable**. Pick a support email and save.
3. **Build > Firestore Database > Create database**. Choose **Production mode** and a location near you.
4. **Project settings (gear icon) > Your apps > Web (`</>`)**. Register an app (no hosting needed). Copy the `firebaseConfig` values.
5. Open `config.js` in this project and paste those values. Set `ADMIN_EMAILS` to your own Google email.
6. In Firestore open the **Rules** tab, paste the contents of `firestore.rules`, replace `you@gmail.com` with your email (same one as in `config.js`), and **Publish**.

## Step 2 — Put it on GitHub Pages
1. On github.com click **New repository**, name it (for example `footballwire`), and create it.
2. Click **uploading an existing file** and drag in everything from this folder (`index.html`, `config.js`, `firebase-adapter.js`, `seed.json`, `firestore.rules`, `README.md`). Commit.
3. **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then Save.
4. After a minute your site is live at `https://YOUR-USERNAME.github.io/footballwire/`.

> Private repository? GitHub Pages from a private repo needs a paid plan (your Pro plan includes it). A public repo is fine too: the Firebase values in `config.js` are not secrets. Your database rules are what protect the data.

## Step 3 — Allow your site to use Google sign-in
In Firebase: **Authentication > Settings > Authorized domains > Add domain**, and add `YOUR-USERNAME.github.io`. Without this step the Google popup is refused.

## Step 4 — Load the MLS data
1. Open your site and click **Sign in with Google** (use the email you put in `ADMIN_EMAILS`).
2. On **My Predictions** scroll to **Owner tools** and press **Load MLS Sprint Season 2027 starter data**. This adds the tournament and the 28 loaded fixtures.
3. After a match ends, turn on **Owner mode** at the top of My Predictions to enter the final score. Points update for everyone.

## Good to know
- **Scoring:** 3 points for the right result, +5 for the exact score.
- **Locking:** picks lock at kickoff in the page itself. Someone technical could bypass that from the browser console, because the database rules do not check kickoff times. Fine for friends, not for prizes.
- **Win probabilities** are estimates from 2026 points per game, not betting odds.
- **Only 28 of 210 matches** are included. Add more with the "Add a verified fixture" form in Owner tools.
- **Leaderboard** shows each player's Google name and photo.
- Free Firebase limits are far above what a small site needs.
