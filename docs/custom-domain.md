# Custom domain: paperstack.ng

Production is https://paperstack.ng (apex). www.paperstack.ng already 308-redirects to the apex. Hosting is Vercel. DNS is on Vercel nameservers (`A` `64.29.17.1` / `64.29.17.65`). The Firebase project is `paperstack-96201`.

Google sign-in must not open `*.firebaseapp.com` in the browser. Glo (a Nigerian ISP) fails on Firebase and Vercel shared hostnames. This repo follows Firebase's [redirect best practices Option 3](https://firebase.google.com/docs/auth/web/redirect-best-practices) for a host that is not Firebase Hosting: Vercel reverse-proxies the auth helper, and the production `authDomain` is `paperstack.ng`.

Do the console steps below before you rely on production Google sign-in. The app switches `authDomain` to the page host as soon as this code is live on paperstack.ng, even if `VITE_FIREBASE_AUTH_DOMAIN` is still `paperstack-96201.firebaseapp.com`.

`auth.paperstack.ng` on Firebase Hosting is not the setup. See the note in `Firebase_Auth_Custom_Domain_Checklist.md`.

## What the code already does

- `vercel.json` rewrites, placed before the SPA catch-all:
  - `/__/auth/:path*` → `https://paperstack-96201.firebaseapp.com/__/auth/:path*`
  - `/__/firebase/:path*` → `https://paperstack-96201.firebaseapp.com/__/firebase/:path*`
- No redirect rule matches `/__/`. The long-lived immutable cache header does not apply to `/__/*`. Responses under `/__/:path*` are `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`.
- The PWA service worker does not navigate-fallback or cache `/__/`.
- On `paperstack.ng` and `www.paperstack.ng`, `authDomain` is `window.location.host` (fallback `paperstack.ng`). On localhost, preview, and any other host it stays `paperstack-96201.firebaseapp.com` unless `VITE_FIREBASE_AUTH_DOMAIN` is a different non-production host.
- Canonical URL, sitemap, robots, and Open Graph come from `site.config.json` `origin` (`https://paperstack.ng`). `src/lib/siteConfig.ts` repeats that origin for the client and for serverless functions. It does not import the JSON file: Vercel’s serverless loader fails on that import. The production build fails if the two copies differ. Set `APP_URL` to override Paystack and push links on staging.
- Google sign-in calls `signInWithPopup`. `signInWithRedirect` is not called. Both flows load `/__/auth/handler` and `/__/auth/iframe` on `authDomain`, and both are covered by the proxy and the service-worker bypass.
- There is no Content-Security-Policy and no `Cross-Origin-Opener-Policy` header today. Popup sign-in needs that to stay true, or a future CSP/COOP must allow the origins listed at the bottom of this file.
- App Check and reCAPTCHA are not used in this repo.

## Vercel environment variables

`VITE_*` values are baked in at build time. Set them, then redeploy production. `APP_URL` is read at runtime by serverless functions.

### Production

| Name | Value |
|---|---|
| `VITE_FIREBASE_AUTH_DOMAIN` | `paperstack.ng` |
| `APP_URL` | `https://paperstack.ng` |

### Preview and Development

| Name | Value |
|---|---|
| `VITE_FIREBASE_AUTH_DOMAIN` | `paperstack-96201.firebaseapp.com` |
| `APP_URL` | Leave unset to fall back to `https://paperstack.ng`, or set the staging origin if payment and reminder links must stay on that deployment. |

Do not set Preview `VITE_FIREBASE_AUTH_DOMAIN` to `paperstack.ng`. Preview hosts are not the OAuth redirect URI. The runtime also ignores a production host in that variable when the page is not on paperstack.ng or www.

After saving Production values, redeploy the Production deployment so the new bundle and `vercel.json` rewrites ship together.

## Outside-code checklist

Complete these in order. Code in this repo cannot do them.

### 1. Firebase Authentication authorized domains

Firebase Console → project `paperstack-96201` → Authentication → Settings → Authorized domains. Add:

- `paperstack.ng`
- `www.paperstack.ng`

Leave `localhost` and `paperstack-96201.firebaseapp.com` in the list. Preview `*.vercel.app` hosts are not required for production. Add a specific preview host only if that preview must sign in.

### 2. Google Cloud OAuth web client

Google Cloud Console → APIs & Services → Credentials → the OAuth 2.0 Web client used by Firebase Auth (the one listed under Firebase Authentication → Sign-in method → Google).

Authorized JavaScript origins:

- `https://paperstack.ng`
- `https://www.paperstack.ng`

Authorized redirect URI:

- `https://paperstack.ng/__/auth/handler`
- `https://www.paperstack.ng/__/auth/handler`

Keep the existing `https://paperstack-96201.firebaseapp.com/__/auth/handler` redirect URI so localhost and preview, which still use the Firebase auth domain, continue to work.

### 3. Vercel env vars and redeploy

Set the Production and Preview values in the tables above. Redeploy Production. Confirm the live bundle's `authDomain` is `paperstack.ng` when you open https://paperstack.ng, and that `GET https://paperstack.ng/__/auth/handler` is the Firebase auth helper rather than the SPA `index.html`. `GET https://paperstack.ng/__/firebase/init.json` should be JSON from the Firebase project, not the SPA shell.

### 4. App Check and reCAPTCHA

This codebase does not call App Check or reCAPTCHA. If you turn either on later, add `paperstack.ng` and `www.paperstack.ng` to the App Check app's allowed domains and to the reCAPTCHA key's domains. Until then there is nothing to change.

### 5. Firebase Auth email templates

Authentication → Templates. For each template you use (email address verification, password reset, email address change), set:

- A custom sender domain you control (DNS verification as Firebase instructs), so messages are not sent only as `noreply@paperstack-96201.firebaseapp.com`.
- Action URL: `https://paperstack.ng/__/auth/action`

That action URL is served by the same `/__/auth/:path*` proxy. Password-reset and verification links in the app already continue to the current origin (`/signin`, `/signup`, or `/admin`).

### 6. Paystack

Paystack dashboard → Settings → API Keys & Webhooks:

- Webhook URL: `https://paperstack.ng/api/paystack-webhook`
- The checkout callback is sent per transaction as `https://paperstack.ng/payment/callback` (from `APP_URL` or `site.config.json`). No extra dashboard callback field is required for the inline flow, but if a callback URL is set on the Paystack dashboard, point it at `https://paperstack.ng/payment/callback`.

There is no Flutterwave integration.

### 7. Google Search Console

Add the property `https://paperstack.ng/` (domain property `paperstack.ng` is fine). Submit `https://paperstack.ng/sitemap.xml`. Canonicals, `robots.txt`, and the sitemap already use that origin.

### 8. If paperstack.ng itself fails on Glo

The auth proxy only removes `*.firebaseapp.com` from the sign-in path. The site still has to load. Vercel's default anycast addresses (`64.29.17.1` / `64.29.17.65`) are shared hostnames Glo has failed before. If https://paperstack.ng itself does not load on Glo, put the domain behind Cloudflare:

- Cloudflare SSL/TLS mode: **Full** (not Flexible).
- Proxy (orange-cloud) only the host records that serve the site: apex `paperstack.ng` and `www`.
- Leave Vercel as the origin. Do not proxy unrelated records (mail, and any future Firebase Hosting records) unless you intend Cloudflare to terminate them too.
- Keep the www → apex 308 on the apex after Cloudflare, or let Cloudflare redirect www to the apex before traffic hits Vercel.

## Sign-in behavior

| Host | `authDomain` | Where `/__/auth/handler` loads |
|---|---|---|
| `paperstack.ng`, `www.paperstack.ng` | That host | Same origin, Vercel proxies to `paperstack-96201.firebaseapp.com` |
| `admin.paperstack.ng` | That host | Same origin, the same `/__/` proxy. `paperstack.ng/admin` redirects home and does not mention this host |
| `localhost`, `*.vercel.app`, other preview/staging hosts | `VITE_FIREBASE_AUTH_DOMAIN` if it is not a production host, otherwise `paperstack-96201.firebaseapp.com` | Directly on `*.firebaseapp.com` |

`signInWithPopup` is what Sign in and Sign up call. A redirect flow would use the same handler URL. The service worker's navigation fallback denylist is `/__/`, so a full-page redirect to `/__/auth/handler` is not replaced with `index.html`.

## If you add a CSP or COOP later

No CSP is set. Popup sign-in also requires that `Cross-Origin-Opener-Policy` stay unset, or be `same-origin-allow-popups` rather than `same-origin`.

If you add a Content-Security-Policy, allow at least:

- `script-src`: `'self' https://apis.google.com https://www.gstatic.com https://accounts.google.com`
- `frame-src`: `'self' https://accounts.google.com https://paperstack-96201.firebaseapp.com https://*.firebaseapp.com` (localhost and preview still frame the Firebase helper; production's helper is `'self'`)
- `connect-src`: `'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebase.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com https://paperstack-96201.firebaseapp.com`
- Paystack, if checkout is included: `https://js.paystack.co https://api.paystack.co`

Firebase Storage CORS in `cors.json` is `origin: *`, which already allows `https://paperstack.ng`.

## Admin host: admin.paperstack.ng

The dashboard is served only on `admin.paperstack.ng`. `https://paperstack.ng/admin` and `https://paperstack.ng/admin/...` redirect to `https://paperstack.ng/` with a 302. The redirect does not mention the admin host. The same Vercel project serves both hosts. `/__/auth` and `/__/firebase` stay proxied on every host, including the admin host, and are still excluded from the site CSP.

### Vercel

In the Vercel project that already serves `paperstack.ng`:

1. Settings → Domains → Add `admin.paperstack.ng`.
2. DNS is already on Vercel nameservers for `paperstack.ng`. Adding the domain in that project creates the record. If Vercel asks you to add it yourself, create a CNAME: host `admin`, target `cname.vercel-dns.com`.
3. Wait until the domain shows Valid. Do not add a separate Vercel project.

### Firebase and Google

1. Firebase Console → Authentication → Settings → Authorized domains → Add `admin.paperstack.ng`.
2. Google Cloud → APIs & Services → Credentials → the OAuth web client used by Firebase Auth. Add authorized JavaScript origin `https://admin.paperstack.ng` and redirect URI `https://admin.paperstack.ng/__/auth/handler`. Keep the existing `paperstack.ng` and `paperstack-96201.firebaseapp.com` entries.
3. Redeploy Firestore rules and indexes (this does not happen from the PR):

```bash
firebase deploy --only firestore:rules,firestore:indexes --project paperstack-96201
```

The first admin is the verified Google account `babalolagreatnation@gmail.com`. Sign in on `https://admin.paperstack.ng` after the domain and the authorized-domain step. The server writes `admins/{uid}` and `adminAllowlist/{email}` on that first sign-in. No password is involved.
