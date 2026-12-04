# Sefer Bottega

A personal library for prompts, checklists and notes. The name combines Hebrew *sefer* (book) with Italian *bottega* (workshop).

## Edit and run locally

- `src/index.html` — page structure
- `src/style.css` — layout, styling, and animations
- `src/app.js` — entries, starter content, storage, and Firebase integration
- `firestore.rules` — per-user data access rules
- `firebase.json` — Firebase deploy settings

Run `npm run check` and `npm run build` after editing. The build copies source files into `dist/` for Firebase Hosting. It uses Node.js and needs no dependency install.

For local editing, run `python3 -m http.server 8000 --directory src` and open http://localhost:8000. Refresh to see changes. Entries are saved in the current browser until you switch to a Firebase library.

## Connect Firebase

1. In your Firebase project, register a Web app and create a Cloud Firestore database in production mode.
2. Enable Authentication > Sign-in method > Email/Password. In Authentication > Users, add the email and password you want to sign in with.
3. Deploy the included rules with `firebase deploy --only firestore:rules --project YOUR_PROJECT_ID` from this directory, or publish their contents in the Firestore Rules console. If the project already has rules for other apps, merge the `/users/{userId}/entries/{entryId}` block before publishing.
4. In Sefer Bottega, open **Firebase sync**, paste the Firebase Web app config as JSON (not a service account key), and sign in. Use **Copy local entries to cloud** to import entries without replacing existing cloud entries. Use the same Firebase project and account to see your library on another browser.

The app shell can be hosted with Sites or Firebase Hosting. Firebase Hosting deployment is optional and uses `firebase deploy --only hosting --project YOUR_PROJECT_ID`. App data is stored under the signed-in user’s Firestore path when connected. Signing out returns to the separate local library.
