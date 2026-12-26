# School catalogue rollout

UNN (Epe Campus) retains the existing root collections, user IDs, subscriptions and department IDs. New schools have independent trees under schools/{schoolId}. Their department IDs use campus:{schoolId}:{slug}. Treat IDs as permanent. A student may switch through Profile. School choice is self-declared, with no institutional verification.

## Before enabling a school

1. Test against a staging Firebase project. Deploy firestore.rules before releasing the app and APIs together. Run the repeated questions worker from the same revision. Existing clients do not understand new department IDs.
2. Open Admin → Schools. The new school form is prefilled for YABATECH (Epe Campus). Verify ND1, ND2, HND1, HND2 with the school. Choose Create draft and Open. The school selection is per browser tab. Save edits before changing schools.
3. Create departments, set options and artwork, then enter courses with title, level, semester and every offering department. Add papers and exam dates. Verify suggested details and imported timetables before publishing. Publishing a school is a separate action from publishing a timetable.
4. Check using two staging student accounts, including a profile switch, cached downloads, deep links, reports, scheduled pushes and Pro access. Publish only after checking the actual institution's grading policy. The calculator still uses the existing five-point model. ND/HND year mappings are for filtering only.
5. After deploying and testing production, publish the school when ready. School publication is one-way in this UI. After enrolment, avoid rolling back to an app that cannot interpret campus IDs.

## Scope

Accounts, pricing, admin permissions, settings, audit history and aggregate account analytics remain platform-wide. The public SEO catalogue and paper share metadata still use root records. Existing storage links are public to anyone with the URL. Campus catalogue filtering does not revoke previously shared files or downloads.

## Repeatable checks

Run the Firestore emulator locally on 127.0.0.1 port 8188 with project demo-schools, then run node scripts/test-schools.mjs. This clears that emulator project. Use SCHOOL_TEST_PORT to change the port. The test exercises publication, enrolment, simultaneous course codes, timetable access, paper access and private bookmarks.
