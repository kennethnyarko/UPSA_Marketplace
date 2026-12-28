# Test register

## Foundation checks performed

These are limited setup checks, not marketplace feature or security tests.

| Check | Status | Evidence / limitation |
|---|---|---|
| Firebase config and indexes JSON parse | TESTED/PASSED | Parsed `firebase.json` and `firebase/firestore.indexes.json` with Python `json.loads` during foundation setup. This does not validate Rules or emulator behavior. |
| Static copy build | TESTED/PASSED | `npm run build` completed and wrote ignored `dist/` output. |
| Hosting Emulator preview | TESTED/PASSED | `npm run serve` started Hosting Emulator using `demo-upsa-marketplace`; HTTP GET `http://127.0.0.1:5005/` returned `200 OK` and the expected placeholder comment. Emulator was stopped with Ctrl+C. This tests only static preview. |
| Local emulator availability | OBSERVED | 2026-12-23 recheck on the development Mac confirmed Java 25 and listeners for Auth, Firestore, Storage, Functions and Hosting. This supersedes the earlier missing-Java blocker. Service availability alone does not verify feature behavior. |
| Marketplace feature tests | NOT IMPLEMENTED | There are no feature tests because no marketplace functionality exists. |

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
