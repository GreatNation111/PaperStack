# Firebase Auth custom domain

Superseded by [docs/custom-domain.md](docs/custom-domain.md).

PaperStack does not host the auth helper on `auth.paperstack.ng` or on Firebase Hosting. Google sign-in on https://paperstack.ng uses Firebase's redirect best-practices Option 3: Vercel reverse-proxies `/__/auth/*` and `/__/firebase/*` to `paperstack-96201.firebaseapp.com`, and the production `authDomain` is the page host (`paperstack.ng` or `www.paperstack.ng`).

Do not add an `auth.paperstack.ng` Firebase Hosting site for this. Follow `docs/custom-domain.md` for the console steps (authorized domains, OAuth client, env vars, email action URL, Paystack, Search Console).
