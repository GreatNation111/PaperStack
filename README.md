<p align="center">
  <img src="public/pwa-512x512.png" alt="PaperStack Logo" width="120" />
</p>

<h1 align="center">PaperStack</h1>

<p align="center">
  An open-source academic resource platform that helps students organize, search, and access past questions and course materials.
</p>

<p align="center">
  <a href="https://paperstack.ng">Live Demo</a> ·
  <a href="#getting-started">Getting Started</a> · 
  <a href="CONTRIBUTING.md">Contributing</a> · 
  <a href="ROADMAP.md">Roadmap</a>
</p>

---

## Why PaperStack exists

Past questions in Nigerian universities live in blurry photocopies and WhatsApp forwards. PaperStack puts them in one fast, installable, offline-capable app, organised by department, level, course and year, with repeated-question detection across exam years, a CGPA calculator, exam reminders and Stacky, an AI study tutor that can answer in Pidgin.

It is built and maintained by one developer in Lagos, Samuel Babalola (GreatNation111), who graduated in 2026. It is live at https://paperstack.ng with about 192 users as of November 2026. Every feature, security fix and release so far has been shipped by one person, including the Firestore security rules, the Paystack payment flow, Capacitor shells for Play Store and App Store, and the CI that guards the API.

## Why open source, and why Codex

PaperStack is MIT licensed so that any institution or student community can run its own copy: the department catalogue, the repeated-questions pipeline and the Firebase rules are all reusable. One maintainer cannot review PRs, triage issues, keep a security-sensitive rules file safe and cut releases while also doing client work. Codex would be used for: (1) first-pass review of every PR against firestore.rules and the api/ functions, (2) issue triage and good-first-issue preparation, (3) release notes and changelog automation, and (4) security review of the Firestore and Storage rules and the payment webhook.

---

## The Problem

In many Nigerian universities, past examination questions are scattered, unreliable, and hard to find. Students rely on informal networks, blurry photocopies, and incomplete collections passed between classmates. There is no centralized, reliable, and accessible system for academic materials.

## The Solution

PaperStack is a Progressive Web App (PWA) that gives students a clean, fast, and organized way to browse, search, and download past questions and course materials — organized by department, course, level, and year. Administrators can upload and manage materials through a built-in admin dashboard.

## Key Features

- 📚 **Organized Course Library** — Browse past questions by department, level, course code, and year
- 🔍 **Search & Filter** — Find specific courses and materials quickly
- 📄 **Built-in PDF Viewer** — View documents directly in the app without downloading
- 🔖 **Bookmarks** — Save courses to your personal library for quick access
- 📲 **Progressive Web App** — Install on mobile and desktop, works offline
- 🔐 **Authentication** — Sign in with Google or email/password via Firebase Auth
- 🛡️ **Admin Dashboard** — Upload materials, manage courses, departments, users, and notifications
- 🔔 **Push Notifications** — Admins can send notifications to all users via Firebase Cloud Messaging
- 📊 **Analytics** — Admin-facing user growth analytics, signup charts, and engagement metrics
- 🎨 **Dark Mode UI** — Polished, mobile-first interface with smooth animations

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript |
| **Build Tool** | Vite |
| **Styling** | Tailwind CSS 4 |
| **Backend** | Firebase (Authentication, Firestore, Storage) |
| **Push Notifications** | Firebase Cloud Messaging + Vercel Serverless Functions |
| **Animations** | Motion (Framer Motion) |
| **Icons** | Lucide React |
| **Routing** | React Router |
| **PWA** | vite-plugin-pwa |
| **Hosting** | Vercel |

## Screenshots

![Home](docs/screenshots/home.jpg)
![Search](docs/screenshots/search.jpg)
![Material View](docs/screenshots/material-view.jpg)
![Admin Upload](docs/screenshots/admin-upload.jpg)
![Mobile PWA](docs/screenshots/mobile-pwa.jpg)

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or higher
- npm
- A [Firebase](https://firebase.google.com/) project with Authentication, Firestore, and Storage enabled
- Firebase Realtime Database enabled if live presence metrics are needed

### Installation

1. **Clone the repository:**

```bash
git clone https://github.com/GreatNation111/PaperStack.git
cd paperstack
```

2. **Install dependencies:**

```bash
npm install
```

3. **Set up environment variables:**

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in your Firebase project credentials. See [Environment Variables](#environment-variables) below.

4. **Start the development server:**

```bash
npm run dev
```

The app will be available at `http://localhost:5173`.

### Building for Production

```bash
npm run build
```

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your values. **Never commit `.env.local`.**

### Client Variables (used in the browser)

| Variable | Description |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Auth helper host. Production: `paperstack.ng`. Preview and local: `paperstack-96201.firebaseapp.com`. See [docs/custom-domain.md](docs/custom-domain.md). |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_DATABASE_URL` | Realtime Database URL for live presence |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Cloud Messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |
| `VITE_FIREBASE_VAPID_KEY` | VAPID key for push notifications |
| `VITE_PAYSTACK_PUBLIC_KEY` | Paystack public key (`pk_test_...` or `pk_live_...`) |

These are public identifiers. App security is enforced by [Firebase Security Rules](https://firebase.google.com/docs/rules), not by keeping these values secret.

### Server Variables (used by Vercel serverless functions only)

| Variable | Description |
|---|---|
| `FB_SA_PROJECT_ID` | Firebase Admin SDK project ID |
| `FB_SA_CLIENT_EMAIL` | Firebase Admin SDK client email |
| `FB_SA_PRIVATE_KEY` | Firebase Admin SDK private key |
| `FIREBASE_DATABASE_URL` | Realtime Database URL used by admin metrics (set to the same URL as the client variable; endpoint identifier, not a credential) |
| `PAYSTACK_SECRET_KEY` | Paystack secret key (`sk_test_...` or `sk_live_...`) |
| `CRON_SECRET` | Shared secret for the daily exam-reminder cron |
| `APP_URL` | Public site URL used in payment and exam reminder links. Production: `https://paperstack.ng`. Preview may set its own origin; unset falls back to `https://paperstack.ng`. |
| `GEMINI_API_KEY` | Server-only Gemini key for Repeated Questions PDF extraction (never prefix with `VITE_`) |

Firebase Admin credentials, payment secrets, and cron secrets must never be prefixed with `VITE_`. They are only used in `api/` serverless functions via `process.env` and are never included in the browser bundle. `FIREBASE_DATABASE_URL` is an endpoint identifier, not a credential, but is used by the server to connect to the configured Realtime Database.

Paystack webhook URL to add in the Paystack dashboard: `https://paperstack.ng/api/paystack-webhook`.

Hobby Vercel only allows one daily Cron Job, 12 serverless functions, and 60s per function. Exam reminders stay on Vercel (`0 5 * * *` → `/api/exam-reminders`). Repeated Questions PDF extraction runs on GitHub Actions ([`.github/workflows/repeated-questions.yml`](.github/workflows/repeated-questions.yml)), not on Vercel. Copy these Vercel values into GitHub Actions secrets: `GEMINI_API_KEY`, `FB_SA_PROJECT_ID`, `FB_SA_CLIENT_EMAIL`, `FB_SA_PRIVATE_KEY`, and optional `FIREBASE_STORAGE_BUCKET`. Admin → Repeated Questions only queues jobs; the worker extracts up to 6 PDFs every 10 minutes. Run the workflow manually for an immediate tick.

A separate local pipeline reads every past-question PDF, finds repeats without calling Gemini, and writes a review file. Dry-run is the default. `--write` upserts `repeated_question_groups` as `pending` so an admin can publish them. See [docs/REPEATED_QUESTIONS_SEED.md](docs/REPEATED_QUESTIONS_SEED.md).

```bash
npm run seed:repeated-questions -- --sample --dry-run
npm run test:repeated-questions
```

## Firebase Setup

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
2. Enable **Authentication** (Google and Email/Password providers).
3. Create a **Firestore Database**.
4. Enable **Firebase Storage**.
5. Enable **Cloud Messaging** and generate a VAPID key pair.
6. Copy the Firebase config values into your `.env.local`.
7. Deploy the Firestore rules from `firestore.rules` and Storage rules from `storage.rules`.
8. For the live domain, finish the non-code steps in [docs/custom-domain.md](docs/custom-domain.md) (Firebase authorized domains, Google OAuth client, Production env vars, Auth email action URL).
9. For live presence, create a Realtime Database in Firebase Console, set `VITE_FIREBASE_DATABASE_URL` locally and in the Vercel build environment, set `FIREBASE_DATABASE_URL` in the Vercel server environment to the same database URL, and deploy all rules:

```bash
firebase deploy --only database,firestore:rules,storage --project YOUR_PROJECT_ID
```

For push notifications via the serverless function, generate a **Firebase Admin SDK private key** from Project Settings → Service Accounts and add the credentials to your Vercel environment variables.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create an optimized production build |

## Project Structure

```
paperstack/
├── api/                        # Vercel serverless functions
│   ├── send-push.ts            # Push notification dispatcher
│   ├── exam-reminders.ts       # Daily exam-day reminder cron (Vercel Hobby)
│   ├── paystack-initialize.ts  # Start a Paystack checkout
│   ├── paystack-verify.ts      # Confirm Paystack payment and grant Pro
│   └── paystack-webhook.ts     # Paystack webhook fallback
├── lib/                        # Server helpers shared by API routes
├── public/                     # Static assets (icons, PWA manifest, service worker)
├── src/
│   ├── app/
│   │   ├── components/         # React components
│   │   │   ├── admin/          # Admin dashboard components
│   │   │   ├── ui/             # Reusable UI primitives
│   │   │   ├── Home.tsx        # Home screen
│   │   │   ├── Explore.tsx     # Course browsing
│   │   │   ├── Library.tsx     # Bookmarks
│   │   │   ├── Profile.tsx     # User profile
│   │   │   └── ...
│   │   ├── context/            # React context (AuthContext)
│   │   ├── cards/              # Route guards
│   │   └── App.tsx             # Main app with routing
│   ├── hooks/                  # Custom hooks and data layer
│   ├── lib/                    # Firebase client initialization
│   ├── services/               # Push notification service
│   ├── styles/                 # Global CSS
│   └── main.tsx                # App entry point
├── firestore.rules             # Firestore Security Rules
├── storage.rules               # Storage Security Rules
├── vite.config.ts              # Vite + PWA configuration
└── package.json
```

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on how to get started, branch naming, pull request expectations, and important rules about not uploading copyrighted academic materials.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for planned features and improvements.

## Security

To report a security vulnerability, please read [SECURITY.md](SECURITY.md). Do not open public issues for security concerns.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.

## Important Note

This repository contains only the PaperStack application source code. **Real academic materials, past questions, student data, and private Firebase data are not included.** Those are stored in Firebase and managed by authorized administrators. Contributors must not upload copyrighted or restricted academic content to this repository.

## Maintainer

**Babalola Samuel Obabiolorunkosi**

---

Built with ❤️ for students who deserve better access to academic resources.