# FootballWire

FootballWire is a responsive football prediction website built with HTML, CSS, JavaScript modules and Firebase Authentication / Firestore.

## Main navigation

The top navigation contains only **My Predictions** and **Leaderboard**. My Predictions shows a left-side league selector and the upcoming fixture list. Account settings are opened from the profile control in the top-right corner; there is no separate Profile navigation tab.

The league selector includes All Leagues, Premier League, LaLiga, MLS, Bundesliga, Serie A, Ligue 1, Champions League, Europa League, Conference League and Other Leagues. A league with no feed data will show an empty state rather than made-up fixtures.

## Run locally

Keep all project files together. From this folder, run:

```powershell
py -m http.server 8000
```

Open `http://localhost:8000`.

## Predictions and profile photo uploads

- Match outcome and exact-score predictions lock at kickoff.
- Correct result = 3 points; exact score = an additional 5 points.
- The account menu in the top-right opens Edit profile.
- Users can upload JPG, PNG or WebP profile photos up to 5 MB.
- Profile uploads use Firebase Storage. Publish `storage.rules` in Firebase Storage → Rules.
- Google sign-in and shared predictions use the Firebase settings in `config.js`.
- Publish `firestore.rules` in Firestore Database → Rules.

## Schedule updates

The fixtures collection already uses a Firestore real-time listener. When an admin or trusted schedule process adds or changes a fixture in Firestore, the app updates for connected visitors without a page reload. The local `seed.json` file is also rechecked every six hours while the page is open.

For automatic multi-league schedule imports, the project includes `fixture-feed/worker.js`, a Cloudflare Worker proxy for football-data.org. It keeps the provider API token server-side and returns normalized fixtures. To enable it:

1. Deploy `fixture-feed/worker.js` as a Cloudflare Worker.
2. Add a Worker secret named `FOOTBALL_DATA_TOKEN` with your football-data.org API token.
3. Optionally set `FOOTBALL_DATA_COMPETITIONS` to the competition codes available on your provider plan. The default is `PL,PD,BL1,SA,FL1,MLS,CL,EL,ECL`.
4. Set `FIXTURE_FEED_URL` in `config.js` to your deployed Worker URL, such as `https://your-worker.your-subdomain.workers.dev/fixtures`.
5. Restart / redeploy the site. The browser checks the feed on load, on returning to the tab, and every 30 minutes. The Worker caches responses for 15 minutes to reduce provider requests.

The worker requests the next 210 days of matches and includes exact kickoff timestamps from the provider in UTC; the website converts these to the visitor's device-local timezone and labels the timezone abbreviation. Provider competition access depends on your football-data.org plan. The response reports any competitions the provider did not return, and those are logged in the browser console rather than silently treated as a complete schedule. The official 2027 MLS Sprint Season begins February 19, 2027; the full league schedule is published by MLS and may be updated as kickoff details are confirmed. See the official MLS schedule announcement: https://www.mlssoccer.com/news/2027-mls-sprint-season-schedule-unveiled.

## Files

- `index.html`, `enhancements.css` — user interface and prediction flow.
- `firebase-adapter.js`, `config.js` — Firebase and optional schedule feed connection.
- `firestore.rules`, `storage.rules` — Firebase security rules.
- `seed.json` — included MLS 2027 starter fixture data.
- `fixture-feed/worker.js` — optional secure schedule proxy.

Never put a sports-data provider API token in a public frontend file such as `config.js`.

## Owner Console, account IDs, announcements and maintenance

- Every Firebase-authenticated account has a stable Firebase Authentication UID. FootballWire saves this as `accountId` in `users/{uid}` and shows the signed-in user's ID in the top-right account menu.
- The **Owner** navigation tab appears only for the verified owner email configured in `config.js` (`ADMIN_EMAILS`). Update the matching allowlist in `firestore.rules` if the owner account changes.
- The Owner Console can send live in-app announcements to connected visitors and enable/disable global maintenance mode. Visitors see the exact message `Application is under maintenance` with the owner's custom note.
- Announcements and maintenance settings use Firestore collections `broadcasts` and `platform/settings`. Publish the updated `firestore.rules` in Firebase Console → Firestore Database → Rules before using these controls.
- Browser push notifications are optional and only appear when a visitor has already granted browser notification permission. The in-app announcement banner works without that permission while FootballWire is open.
- The Owner Console is protected twice: the interface checks the verified owner account, and Firestore rules enforce owner-only writes. Do not remove the owner checks from either place.
