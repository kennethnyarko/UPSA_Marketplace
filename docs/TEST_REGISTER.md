# Test register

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
