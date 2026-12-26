# Shipping PaperStack on Google Play, then the App Store

This is the manual work that code cannot do. The repo already has Capacitor (`ng.paperstack.app`, app name PaperStack, web assets in `dist`), the Android and iOS projects, native sign-in, account deletion, and the RevenueCat webhook. Store billing is **off** until you set the env vars below.

Native commands need **Node 24 or newer**. Capacitor CLI 9 refuses to run on Node 22. The website build does not need Node 24. `npm run build` is still the web build. `npm run build:native` builds the site and copies it into the native projects (`cap sync`). `npm run cap:sync` only copies an existing `dist`.

Do Play first. Apple can wait until you have a cloud Mac build.

## 1. Firebase, before either store

Project: the existing PaperStack Firebase project (`paperstack-96201`).

### Android app

1. Firebase console → Project settings → Add app → Android.
2. Package name: `ng.paperstack.app`.
3. Download `google-services.json` and put it at `android/app/google-services.json`. That file is gitignored. Do not commit it.
4. Add the app’s SHA-1 and SHA-256 (debug and the Play upload key). Play Console → App signing shows the **App signing key** certificate. Also add the upload key if you sign locally. Firebase → Project settings → your Android app → Add fingerprint.

Debug fingerprints from the machine that builds:

```bash
keytool -list -v -alias androiddebugkey -keystore ~/.android/debug.keystore -storepass android
```

Release fingerprints come from the upload keystore in the next section.

5. Authentication → Sign-in method → Google → enable. The Web client ID is created when you add the SHA-1. Google sign-in on the phone uses that client. Error code 10 (`DEVELOPER_ERROR`) means the SHA-1 is missing or `google-services.json` is stale. Download it again after adding the fingerprints.
6. Authentication → Settings → Authorized domains. Add nothing for the store app itself. Email and password sign-in uses the existing Firebase API key. If the key is restricted by HTTP referrer, either leave the Android key unrestricted for the app or the sign-in calls from the WebView will fail. The native Google button does not use a browser OAuth redirect.

### Apple, when you start the iOS app

1. Apple Developer → Identifiers → App ID `ng.paperstack.app` → enable **Sign in with Apple**.
2. Identifiers → Services ID (example `ng.paperstack.app.signin`) → enable Sign in with Apple → configure the return URL Firebase shows you. It looks like `https://paperstack-96201.firebaseapp.com/__/auth/handler`.
3. Keys → create a Sign in with Apple key. Download the `.p8` once.
4. Firebase → Authentication → Sign-in method → Apple → enable. Paste the Services ID, Team ID, Key ID, and the `.p8` contents.
5. Add an iOS app in Firebase with bundle ID `ng.paperstack.app`. Download `GoogleService-Info.plist` into `ios/App/App/GoogleService-Info.plist` (gitignored). In Xcode, or in Codemagic’s file step, the plist must be part of the App target.
6. Apple sign-in is also on the website. The same Firebase Apple provider serves the web popup. Apple is disabled by default. Register paperstack.ng and the exact Firebase callback under the Services ID, configure Firebase privately and set VITE_APPLE_SIGN_IN_ENABLED=true on a test build. Verify Apple sign-in and account creation before enabling the flag for production. Redeploy the website and rebuild each native bundle.

### Cloud Messaging

1. Firebase → Project settings → Cloud Messaging.
2. Android uses `google-services.json`. No extra key.
3. Apple: upload the APNs authentication key (.p8) from Apple Developer → Keys → Apple Push Notifications service. Without it, iOS tokens will register and delivery will fail.
4. The app saves the **FCM** token on `users.fcmTokens`, the same array exam reminders and admin notifications already read. You do not need a new collection.
5. `lib/push.ts` now sends an Android notification channel `paperstack` and an APNs payload next to the existing web push block. Web tokens keep working.

The server does not need a new endpoint for registration. The signed-in app writes the token with the existing Firestore rule that already allows the owner to update `fcmTokens`.

## 2. Google Play

### Console

1. [Play Console](https://play.google.com/console) → Create app → PaperStack → App → Free.
2. Default language English. Category Education.
3. Finish the dashboard tasks: privacy policy, ads (no), content rating questionnaire, target audience (18 and over is the safe answer unless you have a children’s policy; PaperStack is for university students), news (no), data safety, store listing.

### Signing keystore

Create the upload key once and store it outside the repo (password manager plus an offline copy).

```bash
keytool -genkeypair -v \
  -keystore paperstack-upload.jks \
  -alias paperstack \
  -keyalg RSA -keysize 2048 -validity 10000
```

Never commit the `.jks`. Enroll in **Play App Signing**. Google holds the app signing key. You hold the upload key. Add both SHA-1 and SHA-256 to Firebase. The one students’ phones verify is the **app signing** certificate, so that SHA-1 is the one that matters for Google sign-in in production.

`android/app/build.gradle` reads the upload key from `android/keystore.properties` when that file exists (gitignored). Example:

```properties
storeFile=../paperstack-upload.jks
storePassword=...
keyAlias=paperstack
keyPassword=...
```

Put the `.jks` next to `android/` or change `storeFile` to an absolute path. Without this file, debug builds still compile. Release builds need it.

### App bundle

From the repo, on Node 24, with the Android SDK installed:

```bash
npm run build:native
cd android
./gradlew bundleRelease
```

The file is `android/app/build/outputs/bundle/release/app-release.aab`. Upload it to Play Console → Testing → Internal testing → Create release. Add yourself as an internal tester. Install from the Play testing link, not from a sideload, when you want to test Google sign-in and billing against the Play signing certificate.

### Data safety form

Answer from what the app actually does:

| Question | Answer |
|---|---|
| Does the app collect or share data? | Yes, collect. Share: no sale of data. |
| Data is encrypted in transit | Yes |
| Users can request deletion | Yes. Profile → Delete account |
| Account info (name, email, user ID) | Collected, required for the account, not shared with advertisers |
| App activity (papers opened, study actions) | Collected for the product, not sold |
| Photos (optional profile picture) | Collected only if the student uploads one |
| Device IDs / push token | Collected to send exam reminders |
| Financial info | Google Play handles the card. We store the plan and expiry, not the card number |
| Purchases | Play Billing for Pro. The website still uses Paystack and is a separate surface |

Privacy policy URL: `https://paperstack.ng/privacy`

### Store listing

Short description: Past questions, exam dates, and study help for Nigerian universities.

Full description: say it is the PaperStack app, not a link to the website. Do not tell reviewers to open paperstack.ng to install it.

Screenshots: phone screens of Home, a past question, the timetable, Profile, and the Pro screen. Take them from an internal-testing build so the status bar looks like an app. You need at least two phone screenshots. A 1024×500 feature graphic is required for production.

Content rating: complete the IARC questionnaire. No violence, no user-generated public chat in the store build (WhatsApp support opens outside).

Internal testing is enough to prove sign-in, a paper, offline library, delete account, and (later) a license-test purchase. Production needs the closed-test requirements Play currently asks for on new personal accounts. Follow the checklist Play shows. Do not guess the tester counts. The console states them.

### Deep links

The app handles:

- `https://paperstack.ng/share/:paperId` → opens that paper
- `https://paperstack.ng/gift/:code` → gift redeem
- `https://paperstack.ng/signup?ref=:code` → referral
- `paperstack://share/:paperId`, `paperstack://gift/:code`, `paperstack://signup?ref=:code` for testing before verification

Set `ANDROID_SIGNING_SHA256` in Vercel's Production environment. Use Play Console → App integrity → App signing → App signing key certificate → SHA-256. The upload key signs uploads only. For a key rotation, separate active fingerprints with commas. Redeploy and verify `https://paperstack.ng/.well-known/assetlinks.json` returns HTTP 200 JSON without redirects. Verify on a Play internal testing install with `adb shell pm get-app-links ng.paperstack.app`.

## 3. What the store app is not allowed to show

Already in the code, only when `Capacitor.isNativePlatform()` is true:

- The marketing landing page is skipped. The app opens the splash, then welcome or home.
- The PWA install prompt, Profile “Install PaperStack”, and the service-worker “refresh the site” toast stay off.
- Pro does not show Paystack, “ask someone to pay”, gift checkout, or auto-renew. Those stay on the website.
- Paper and invite sharing uses the Android or iOS share sheet.

Offline papers stay in IndexedDB, which the WebView already has. Capacitor Preferences is a small key-value store and is a poor place for PDF bytes, so saved papers were not moved.

## 4. Account deletion

Profile → Delete account → hold the button. `POST /api/delete-account` is a rewrite onto the existing `api/admin-delete-user` function (`?self=1`). It does not add a Vercel function.

The handler deletes the Firebase Auth user, `users/{uid}` and its subcollections, `contributors/{uid}`, that user’s `pwa_installations`, and `admins/{uid}` if they delete themselves. It writes `deleted_accounts/{uid}` first so an old ID token cannot keep using the app. Shared papers and courses stay.

If the server call fails, the app sets `accountDeletionRequested` and `accountDeletionRequestedAt` on the user document so you can finish it. Deploy the rules or that fallback write is rejected:

```bash
firebase deploy --only firestore:rules --project paperstack-96201
```

Rules change to deploy:

- `userSelfUpdateFields` now includes `accountDeletionRequested` and `accountDeletionRequestedAt`.
- `deletionRequestOk()` allows the owner to set the flag to true once, with `request.time`. They cannot clear it.

No other rule behavior changed. Admin deletion of another user is unchanged and still refuses to delete a different admin.

## 5. RevenueCat and the store products

**Billing launch is blocked:** read [Billing prelaunch QA](BILLING_PRELAUNCH_QA.md) before creating/activating products or setting the enable flag. Existing overlap/refund behavior must be fixed and retested first. These passes are limited-duration and should be repeatable, not permanent non-consumables. Google Play one-time products must be consumed to allow repurchase; verify RevenueCat's automatic consumption configuration. For iOS, confirm limited-duration non-renewing subscription product type and SDK/webhook compatibility with TestFlight. Do not turn on paid billing or change existing products on the strength of this checklist alone.

| Product id | Plan | Store price (guide) | Web Paystack price |
|---|---|---|---|
| `exam_week` | Exam Week, 7 days | ₦1,200 | ₦1,000 |
| `semester` | Semester, until this semester’s exams | ₦2,900 | ₦2,400 |
| `full_session` | Full session, until this session’s exams | ₦4,900 | ₦4,000 |

Play and App Store prices are set in each console in local currency. ₦1,200 / ₦2,900 / ₦4,900 are the prices to enter. The app shows the store’s own price string when the SDK returns one, and these amounts as the fallback. The website prices do not change.

### RevenueCat

1. Create a project. Add the Play app (`ng.paperstack.app`) and, later, the iOS app with the same id.
2. The server derives timed access from verified purchases, not RevenueCat entitlement display. Do not attach repeatable consumables to an entitlement interpreted as timed Pro access; RevenueCat may display them as unlocked permanently. Verify the selected product types and offering.
3. Offering: `default`, with three packages whose product ids are `exam_week`, `semester`, and `full_session`.
4. Copy the **public** SDK keys into Vercel (Production, and Preview if you ship a preview shell):
   - `VITE_REVENUECAT_ANDROID_KEY`
   - `VITE_REVENUECAT_IOS_KEY`
   - `VITE_REVENUECAT_ENABLED` = `true`
5. Leave those unset until the accounting/refund blockers and signed-device sandbox checks in the billing QA document are resolved. Unset or anything other than `true` keeps the buy button disabled. The Paystack UI is still hidden on the native Pro screen.
6. Webhook URL: `https://paperstack.ng/api/revenuecat-webhook`
   Authorization header value: a long random secret.
   Vercel env: `REVENUECAT_WEBHOOK_SECRET` = that same secret.
   This path is a rewrite to the existing `api/paystack-webhook` function. It does not add a function. Hobby stays at 12 functions.
7. Verify the actual non-renewing purchase, cancellation/refund and reversal event types for the selected products; configure Apple/Google server notifications before testing. The current handler grants on `NON_RENEWING_PURCHASE` and `INITIAL_PURCHASE`. Its refund logic is a known launch blocker; it does not correctly preserve other paid/gift/bonus access. See billing QA.
8. The purchase is applied to `event.app_user_id`. The app calls RevenueCat `logIn` with the Firebase uid, so the id is the Firebase uid. Anonymous `$RCAnonymous…` ids are ignored.
9. Granting uses `grantPremiumFromPayment` → `computePlanExpiry`. An unexpired plan is extended from its current expiry (same idea as `extendExpiry`). Semester and full session still end on the student’s exam dates when those dates exist. The payment id is `rc_<transaction id>` so a retried webhook does not add the plan twice.
10. If the Firebase user document does not exist yet, the webhook returns 500 so RevenueCat retries.

Play Console → License testing: add your tester account so you can buy without being charged. A successful test should flip `users/{uid}.isPremium` and set `premiumExpiresAt`. The app does not grant Pro on the phone. It waits for this webhook.

## 6. Apple, later

You do not need a Mac. [Codemagic](https://codemagic.io) (or a similar cloud Mac) can build the `ios/` project.

1. Apple Developer Program enrollment. This is the slow part.
2. App Store Connect → New App → bundle ID `ng.paperstack.app`, name PaperStack, SKU `paperstack-ios`.
3. Codemagic: connect the GitHub repo, workflow on `main` or a release branch.
   - Stack: Xcode, current stable.
   - `npm install` then `npm run build:native`. The build machine needs Node 24.
   - Use the generated Swift Package Manager project. Run `npx cap sync ios` before archiving.
   - Code signing: App Store automatic, bundle id `ng.paperstack.app`.
   - Build `App.xcworkspace`, scheme `App`, export an App Store ipa.
4. In Xcode (or a Codemagic signing capability) enable:
   - Sign in with Apple
   - Push Notifications
   - Associated Domains: `applinks:paperstack.ng`
   - Background Modes → Remote notifications
5. The repo’s `ios/App/App/Info.plist` already has the `paperstack` URL scheme. Associated domains still have to be on the App ID and in the entitlements Codemagic signs with.
6. Set `APPLE_APP_ID_PREFIX` in Vercel's Production environment to the ten characters before `.ng.paperstack.app` in the signed application identifier. Check Apple Developer → Identifiers → ng.paperstack.app. This often equals the Team ID. Redeploy and verify `https://paperstack.ng/.well-known/apple-app-site-association` returns HTTP 200 JSON without redirects. Test a shared paper link from Messages or Notes on a signed install.

   Both public identifiers are optional and independent. The build skips each missing association and rejects malformed identifiers. Never put APNs, Apple sign-in or signing private keys in these fields. Run `npm run test:native` to test generation with fixtures.

   Run `npm run build:native` after installing dependencies to regenerate the iOS Swift package links. Xcode must bundle GoogleService-Info.plist and register its REVERSED_CLIENT_ID URL scheme for Google sign-in. Verify the final signed app's aps-environment entitlement matches the profile (development for debug, production for TestFlight and App Store distribution). Enable Push Notifications, Associated Domains and Sign in with Apple for the explicit App ID and refresh signing profiles. Upload the APNs authentication key to Firebase Cloud Messaging for both environments. Use Firebase Authentication's exact Apple callback URL. Test sign-in, account deletion, foreground and background delivery, and notification taps on signed devices.

7. App Store Connect products: verify the corresponding three limited-duration, repeatable product IDs and prices and SDK compatibility. Do not create them as permanent non-consumables. See billing QA before activation.
8. Review notes: tell the reviewer to create an account with email, or use the Google / Apple button. Point at Profile → Delete account. Say Pro is purchased inside the app and there is no link out to pay. Privacy policy: `https://paperstack.ng/privacy`.
9. Guideline 4.2: the binary does not open on the marketing site and does not ask the reviewer to install a PWA. Do not put “also available at paperstack.ng” on the review login screen.
10. Review Guideline 4.8 before submission. Confirm Apple sign-in works alongside Google on a signed device. A disabled button does not satisfy the requirement.
11. Guideline 3.1.1: the native Pro screen has no Paystack button, no gift payment link, and no “pay on the website” link.

Screenshots for the 6.7-inch and 6.1-inch iPhone sizes are required. Capture them from the Codemagic simulator or from TestFlight.

## 7. Env vars to add in Vercel

Leave them empty until the step above says to fill them.

| Name | Where | Purpose |
|---|---|---|
| `VITE_REVENUECAT_ENABLED` | client build | `true` turns on store purchases. Anything else leaves the button disabled. |
| `VITE_REVENUECAT_ANDROID_KEY` | client build | RevenueCat public Android SDK key |
| `VITE_REVENUECAT_IOS_KEY` | client build | RevenueCat public iOS SDK key |
| `REVENUECAT_WEBHOOK_SECRET` | server | Exact Authorization header value from the RevenueCat webhook |

Changing a `VITE_` value requires a new web build. The store binary only picks it up after `npm run build:native` and a new store upload. The webhook secret is read on the server and does not need a new app binary.

## 8. Checks before you upload

- Sign in with Google on an internal-testing build.
- Open a paper, save it, turn on airplane mode, open it from Library.
- Profile → Delete account on a throwaway user, then confirm that user cannot sign in.
- With billing still off, the Pro screen shows the three store prices and no Paystack button.
- After the accounting fixes, use a separate test backend with license-test accounts. Verify actual store repurchase after expiry, duplicate webhook idempotency, cross-provider refund preservation, and no unintended Paystack renewal. Keep production billing disabled until all checks in the billing QA document pass.
