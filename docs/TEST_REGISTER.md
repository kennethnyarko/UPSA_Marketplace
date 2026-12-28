# Test register

## JPEG structure and maintenance reporting — IMG-02 / OPS-01

2026-12-28, integration/backend at 5c95c5d plus local changes. A malformed synthetic JPEG was initially accepted. The updated checks accepted a generated grayscale JPEG and rejected invalid frame and scan components and concatenated images. A simulated queue failure emitted the expected event and allowed audit processing to continue. A healthy retry produced no additional error event.

**PASS** — `node --test tests/unit/*.test.mjs` passed 30 tests. `node scripts/check-backend-snapshot.mjs` passed 126 including those 30 on demo-upsa-marketplace. Zero failed, skipped or cancelled. Two expected verification_maintenance_failed events appeared during simulated failures. The Java deprecation warning recurred. Temporary emulators stopped. Live alerts, browser flows and full image decoding remain unverified.

## Verification cleanup failures — CLEAN-01

2026-12-28, integration/backend at 5c95c5d plus local maintenance changes. Ran `node scripts/check-backend-snapshot.mjs` on demo-upsa-marketplace. All 124 tests passed, none skipped or cancelled. The Java deprecation warning recurred. Temporary emulators stopped.

Repeated simulated deletion failure kept approval pending and reported an incomplete run. Retrying after recovery completed deletion. A malformed synthetic path left its record pending while another record completed and an expired audit was deleted. Tests called maintenance directly. Scheduler timing and administrator alert delivery remain unverified.

## PNG structure — IMG-01

2026-12-28, integration/backend at ea92630 plus local image checks. A synthetic duplicate header initially failed to trigger rejection. The regression test now rejects duplicate headers and interrupted image data while accepting consecutive data chunks. This checks structure only, without decoding pixels.

**PASS** — `node --test tests/unit/*.test.mjs` passed 28 tests. `node scripts/check-backend-snapshot.mjs` passed 123 tests including those unit tests on demo-upsa-marketplace, with zero failed, skipped or cancelled. The Java sun.misc.Unsafe warning recurred. Temporary emulators stopped.

## Combined backend — INT-01

2026-12-28 (Chicago), integration/backend at 1fe3259 plus working-tree runner and loopback port changes. Node 22.23.3, Java 25.0.4.1. Ran `node scripts/check-backend-snapshot.mjs` from the repository root with synthetic data on demo-upsa-marketplace. The temporary build used current sources without commit overlays. Auth, Functions, Firestore (18080), Hosting and Storage started and stopped.

**PASS** — 122 passed, 0 failed, 0 skipped, 0 cancelled across unit, integration, security and SDK onboarding tests. The rules runtime emitted a Java sun.misc.Unsafe deprecation warning. Browser page flows and online operation remain unverified.

## Local marketplace rehearsal — MARKET-01

2026-12-27 (Chicago time), Node 22.23.3 and Java 25. Ran `node scripts/check-backend-snapshot.mjs`. **PASS** — 122 tests including nested cases, 0 failures or skips. The temporary demo suite shut down after the run. A Java deprecation warning appeared during Storage startup.

The isolated build used this workflow code plus Auth/configuration from `ce38047`, the profile callable from `e8cd00b` and profile Rules from `74b1191`, with Firestore redirected to loopback port 18080. The earlier exploratory 117-test run is superseded by this run. This is not a result for a merged main branch.

- `tests/e2e/backend-onboarding.test.mjs` used built browser SDK modules in Node against local callable endpoints. It exercised email verification, repeat profile creation, denied draft creation before ID approval, ID review by a second account, publication, browsing and logout.
- `tests/integration/marketplace.test.mjs` invoked the callable handler with synthetic contexts backed by emulator accounts. It covered upload races, three rejections, cleanup retry, audit expiry, owner and image boundaries, tied timestamps, participant privacy, closure, report duplicates and resumable deletion. The outage was simulated. Recovery ran manually.
- `tests/unit/marketplace-images.test.mjs` checked the PNG size boundary, malformed inputs and leap-day expiry. The suite also ran earlier administrator, authentication, profile, Firestore and Storage tests.

Pending browser, operational and staging checks are listed in [the service handoff](MARKETPLACE_BACKEND.md). No production or real student data was used.

## Local administrator authorization — ADMIN-01

2026-12-27, Node 22.23.3. Ran from the repository root with port 9099 free.

```sh
node_modules/.bin/firebase emulators:exec --only auth --project demo-upsa-marketplace "node --test tests/integration/admin-authorization.test.mjs"
```

**PASS** — 3 tests, 0 failed or skipped. The synthetic account was deleted and the temporary Auth emulator stopped. Checked missing callers, forged fields, non-boolean claims, invalid operator inputs, local environment guards, non-admin denial, grants after token refresh, revocation with a stale token, preservation of unrelated claims, disabled and deleted users. The test passes emulator-verified tokens to the shared guard. No administrative feature endpoint, live administrator roster or production access was tested.

## Marketplace email eligibility — AUTH-06

2026-12-23, Node 22.23.3. Ran `npm run build` then `node --test tests/unit/*.test.mjs tests/integration/*.test.mjs`. **PASS** — 46 tests including nested cases, 0 failed or skipped.

`tests/integration/marketplace-access.test.mjs` exercised signed-out, unverified, verified and logged-out states with synthetic accounts on the local Auth emulator. Only a verified UPSA address produced read-only eligibility. A verified external address, caller-supplied approval flags and missing environment settings could not produce eligibility. These checks cover browser service output only. Firestore, Storage and trusted Functions must enforce access independently.

## Local password reset — AUTH-05

2026-12-23, Node 22.23.3. Ran `npm run build` and `node --test tests/unit/student-email.test.mjs tests/integration/firebase-environment.test.mjs tests/integration/student-registration.test.mjs tests/integration/student-session.test.mjs tests/integration/student-verification.test.mjs tests/integration/student-password-reset.test.mjs`. **PASS** — 42 tests including nested cases, 0 failures or skips.

Using the local Auth emulator at 127.0.0.1:9099, the built service returned the same response for known and unknown synthetic addresses. Invalid inputs, missing local origin, invalid codes and code reuse were rejected. A successful reset left the client signed out. The old password failed and the new one restored the same UID. Cleanup removed the temporary account. No real email delivery, browser form or expired link was tested.

## Email verification — AUTH-04

2026-12-23, Node 22.23.3. Ran `npm run build` and `node --test tests/unit/student-email.test.mjs tests/integration/firebase-environment.test.mjs tests/integration/student-registration.test.mjs tests/integration/student-session.test.mjs tests/integration/student-verification.test.mjs`. **PASS** — 39 tests including nested cases, 0 failures or skips.

The local Auth emulator on 127.0.0.1:9099 generated a verification code for a temporary synthetic account. The test applied the code through the SDK, checked the refreshed email claim, rejected reuse, checked logout and verified a subsequent login. It also checked missing origin, missing session and suppression of requests for an already verified address. Cleanup deleted the account. No real inbox, browser page, student-ID approval or marketplace access was tested.

## Local login and logout — AUTH-03

2026-12-23, Node 22.23.3. Ran `npm run build` then `node --test tests/unit/student-email.test.mjs tests/integration/firebase-environment.test.mjs tests/integration/student-registration.test.mjs tests/integration/student-session.test.mjs`. **PASS** — 37 tests including nested cases, 0 failed or skipped.

Against the local demo Auth emulator on 127.0.0.1:9099, a temporary synthetic account signed out twice, signed in with its original UID and unverified status, and signed out again. Wrong credentials and an unknown account both returned the same error and left the signed-out session empty. Invalid input and unsupported origins were rejected. Cleanup deleted the synthetic accounts. This tests built services in Node with a simulated origin, without a browser page or marketplace authorization checks.

## Local registration — AUTH-02

2026-12-23, Node 22.23.3. Ran `npm run build` then `node --test tests/integration/student-registration.test.mjs tests/integration/firebase-environment.test.mjs tests/unit/student-email.test.mjs`. **PASS** — 3 registration tests, 3 configuration tests and 25 email tests. No failures or skips.

The built browser service ran in Node with a simulated Hosting origin against the demo Auth emulator on 127.0.0.1:9099. Tested invalid inputs, missing local origin, weak password, normalized signup, server reload, unverified state and duplicate rejection. Cleanup deleted the temporary synthetic account. No page, verification email or protected marketplace access was tested.

## Student email input — AUTH-01 (D-02, D-03)

2026-12-23, Node 22.23.3. Ran `npm run build` then `node --test tests/unit/student-email.test.mjs tests/integration/firebase-environment.test.mjs`. **PASS** — 25 email cases and 3 environment checks, 0 failures or skips.

The browser service `normalizeStudentEmail(input)` accepts ordinary ASCII email syntax, trims outer whitespace, preserves the local part and normalizes the exact UPSA domain to lowercase. Invalid input returns `null`. Tests used synthetic strings, including lookalike domains. This check grants no access. Account creation, email ownership and trusted authorization are separate.

## Local client configuration — ENV-01

2026-12-23 (Chicago time), Node 22.23.3. Ran `npm run build` and `node --test tests/integration/firebase-environment.test.mjs`. **PASS** — 3 passed, 0 failed. Using simulated origins in Node, verified missing/unsupported mode and origin rejection, shared demo app and local Auth, Firestore, Storage and Functions settings. Compared HTTP responses from local Hosting on port 5005 with the built configuration and five SDK files. All six matched. No accounts or records were used. Browser journeys and live service operations remain untested by this check.

## Foundation checks performed

These are limited setup checks, not marketplace feature or security tests.

| Check | Status | Evidence / limitation |
|---|---|---|
| Firebase config and indexes JSON parse | TESTED/PASSED | Parsed `firebase.json` and `firebase/firestore.indexes.json` with Python `json.loads` during foundation setup. This does not validate Rules or emulator behavior. |
| Static copy build | TESTED/PASSED | `npm run build` completed and wrote ignored `dist/` output. |
| Hosting Emulator preview | TESTED/PASSED | `npm run serve` started Hosting Emulator using `demo-upsa-marketplace`; HTTP GET `http://127.0.0.1:5005/` returned `200 OK` and the expected placeholder comment. Emulator was stopped with Ctrl+C. This tests only static preview. |
| Local emulator availability | OBSERVED | 2026-12-23 recheck on the development Mac confirmed Java 25 and listeners for Auth, Firestore, Storage, Functions and Hosting. This supersedes the earlier missing-Java blocker. Service availability alone does not verify feature behavior. |
| Marketplace feature tests | ADDED AFTER SETUP | See MARKET-01 for the isolated rehearsal. See INT-01 for the combined branch. |

## Trusted student profile — PROFILE-01

2026-12-23, Node 22.23.3. Ran `node --test tests/integration/student-profile.test.mjs` against demo-upsa-marketplace Auth (9099), Functions (5001) and Firestore (8080). **PASS** — 7 passed, 0 failed or skipped. Temporary synthetic accounts and profiles were removed.

Call `ensureStudentProfile` with `{}` after refreshing the verified UPSA session. The callable returns `{ created: true }` once and `{ created: false }` for an existing matching profile. The tests verified the three allowed fields, concurrent creation and unchanged timestamps on retry. Anonymous, unverified, wrong-domain, disabled, malformed and forged requests were rejected. A conflicting record was preserved. No browser page or direct client permissions were tested.

## Firestore baseline — FS-01

On 2026-12-23, ran `node --test tests/security/firestore-baseline.test.mjs` with Node 22.23.3 against the existing `demo-upsa-marketplace` Firestore emulator at `127.0.0.1:8080`. The first run could not connect inside the sandbox. The local retry passed (1 passed, 0 failed, 0 skipped).

The test created a temporary synthetic profile, confirmed that a signed-out client received a permission denial for a direct document read, and deleted the fixture. Reproducible test and assertion in `tests/security/firestore-baseline.test.mjs`. This result covers only that read.

## Firestore profile baseline — FS-02

On 2026-12-23 (Chicago time), ran `node --test tests/security/firestore-baseline.test.mjs` against the running `demo-upsa-marketplace` Firestore emulator on 127.0.0.1:8080. **PASS** — 12 passed, 0 failed, 0 skipped, including the original FS-01 case.

The emulator denied direct reads, creates, updates and deletes at `users/{uid}` for a signed-out visitor, a simulated signed-in owner and another signed-in user. Each case used a unique synthetic path. Only setup and cleanup bypassed Rules. These expectations describe the current deny-all policy. Revisit them when profile permissions change.

## Storage image baseline — ST-01

On 2026-12-23 (Chicago time), ran `node --test tests/security/firestore-baseline.test.mjs tests/security/storage-baseline.test.mjs` against the existing local `demo-upsa-marketplace` emulators (Firestore 8080, Storage 9199). **PASS** — 24 Storage cases and 12 Firestore cases passed, 0 failed, 0 skipped.

For each private verification and listing image path, a visitor, the signed-in owner and a different signed-in user attempted upload, download, overwrite and deletion. All 24 requests returned `storage/unauthorized`. The test used a temporary one-pixel PNG and bypassed Rules only for setup and cleanup. This verifies the deny-all starting policy. Approved access and image validation remain untested.

## Minimal profile permissions — FS-03

2026-12-27 (Chicago time), Node 22.23.3. Ran `node --test tests/security/firestore-baseline.test.mjs` on the existing demo-upsa-marketplace Firestore emulator at 127.0.0.1:8080. **PASS** — 31 passed, 0 failed or skipped. This supersedes the deny-all profile read expectations in FS-02.

Verified UPSA owners and peers could fetch a single synthetic minimal profile. Missing verification, wrong domains, private fields, malformed profiles, collection queries, unrelated paths and direct client writes were denied. The owner check also requires a verified UPSA email. Tests used simulated Auth claims. Storage and trusted Functions were outside this run.

## Record future tests

For each future test, record:

| Field | Value |
|---|---|
| Test ID / requirement | |
| Scenario and expected result | |
| Test level / environment | |
| Synthetic fixture used | |
| Command or procedure | |
| Actual result and date | |
| Evidence location | |
| Status (NOT RUN / PASS / FAIL / BLOCKED) | |

Use fake identities, messages, listings, reports, and ID sample images only. Never use real student data in local tests. `npm run test:rules` intentionally exits nonzero while there are no Rules test files; it will not claim an empty suite passed.
