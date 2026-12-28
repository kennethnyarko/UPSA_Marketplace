# Deployment plan

**Status: production/staging not configured or deployed.** The root `firebase.json` is prepared for local emulators and a static build target. It does not establish Firebase projects, credentials, Hosting sites, or deployment authorization.

The intended path remains local emulators → separate staging project with synthetic data → production after the required readiness and approval gates. The local scripts only build and start emulators; they do not deploy. Do not run `firebase deploy` until the project owner has created and verified the intended target projects, both students understand the selected target, all Rules/tests have evidence, rollback and ownership are defined, and any real-data approval exists.

The owner must create and control separate staging/production Firebase projects and ensure at least two named project owners. Real student IDs/data must not be collected or used until supervisor/ethics/privacy approval is obtained.

## Integration branch readiness review

**Hold online release.** The local test build uses synthetic data, temporary Hosting asset directories and Node SDK calls. A running Hosting emulator does not establish that the website works.

| Area | Evidence to obtain before an online demonstration |
|---|---|
| Target selection | Owners approve a separate synthetic staging project. Review explicit target selection in src/config/index.js, functions/src/admin/local-auth.js, functions/src/auth/student-profile.js and functions/src/common.js. Preserve rejection of unknown targets. The current code requires local emulators. |
| Browser | Run the joint checks in FRONTEND_BACKEND_INTEGRATION.md. Include approvals, rejections, failed uploads, messaging, reports and deletion. Check reload behavior, keyboard navigation, focus, labels and status announcements. |
| Images | Check real browser transfer of a synthetic boundary-size image. Agree whether 5 MB means 5,000,000 bytes or the implemented 5,242,880 bytes. Review bounded decoding, metadata privacy and abandoned uploads before real data. |
| Operations | Verify hosted indexes, email links, administrator grant and revocation, scheduler timing, notification delivery and recovery under OPERATIONS.md. |
| Release | Record peer review, dependency review, project ID, commit, operator, rollback version and verification outcome. Stop on unexpected target, unauthorized access or cleanup failure. Rehearse rollback with synthetic records before release. |
