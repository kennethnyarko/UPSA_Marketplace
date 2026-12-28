# Test register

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
| Full Auth/Firestore/Storage/Functions emulator suite | BLOCKED | Java runtime is not installed on the inspected Mac. Full emulator startup and Rules compilation/testing were not run. |
| Marketplace feature tests | NOT IMPLEMENTED | There are no feature tests because no marketplace functionality exists. |

## Trusted student profile — PROFILE-01

2026-12-23, Node 22.23.3. Ran `node --test tests/integration/student-profile.test.mjs` against demo-upsa-marketplace Auth (9099), Functions (5001) and Firestore (8080). **PASS** — 7 passed, 0 failed or skipped. Temporary synthetic accounts and profiles were removed.

Call `ensureStudentProfile` with `{}` after refreshing the verified UPSA session. The callable returns `{ created: true }` once and `{ created: false }` for an existing matching profile. The tests verified the three allowed fields, concurrent creation and unchanged timestamps on retry. Anonymous, unverified, wrong-domain, disabled, malformed and forged requests were rejected. A conflicting record was preserved. No browser page or direct client permissions were tested.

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
