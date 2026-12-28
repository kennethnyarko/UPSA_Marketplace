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

## Foundation checks performed

These are limited setup checks, not marketplace feature or security tests.

| Check | Status | Evidence / limitation |
|---|---|---|
| Firebase config and indexes JSON parse | TESTED/PASSED | Parsed `firebase.json` and `firebase/firestore.indexes.json` with Python `json.loads` during foundation setup. This does not validate Rules or emulator behavior. |
| Static copy build | TESTED/PASSED | `npm run build` completed and wrote ignored `dist/` output. |
| Hosting Emulator preview | TESTED/PASSED | `npm run serve` started Hosting Emulator using `demo-upsa-marketplace`; HTTP GET `http://127.0.0.1:5005/` returned `200 OK` and the expected placeholder comment. Emulator was stopped with Ctrl+C. This tests only static preview. |
| Full Auth/Firestore/Storage/Functions emulator suite | BLOCKED | Java runtime is not installed on the inspected Mac. Full emulator startup and Rules compilation/testing were not run. |
| Marketplace feature tests | NOT IMPLEMENTED | There are no feature tests because no marketplace functionality exists. |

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
