# ST Consumables

React + Vite + Firebase (Auth + Firestore), deployed on Vercel.

## Setup
1. Firebase console: new project -> add Web app -> copy the config into `.env` (see `.env.example`).
2. Authentication -> Sign-in method -> enable **Email/Password**.
3. Firestore Database -> create (production mode, region asia-south1) -> **Rules** tab -> paste `firestore.rules` -> Publish.
4. Copy `login-bg.jpg` from the payroll project's `public/` folder into this project's `public/` folder.
5. `npm install` then `npm run dev`.
6. Create the first account on the Sign up tab: it becomes Admin automatically. Later sign-ups wait in Approvals.

## Deploy (Vercel)
Push to GitHub, import the repo in Vercel, add the six `VITE_FIREBASE_*` values under Environment Variables, deploy.
Then add the Vercel domain in Firebase -> Authentication -> Settings -> Authorized domains.
