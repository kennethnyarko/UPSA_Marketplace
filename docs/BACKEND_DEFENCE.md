# UPSA Marketplace defence practice

Use these as practice answers. Describe only work you can explain and demonstrate. Use synthetic examples on demo-upsa-marketplace. Check the current test register before quoting results.

## 1. Architecture and team roles

**What was your responsibility?** My focus was Firebase configuration, backend services, permissions and tests. My teammate owns the pages and controls students interact with.

**What happens when a student clicks Publish?** The page sends a listing ID through the service adapter. The backend checks the caller and listing before accepting the request. The page should wait for confirmation before showing success.

**Why Firebase?** It brings authentication, database records, file storage and server functions together. The local emulators let us practise with synthetic accounts.

Evidence — src/services/functions/marketplace.js and functions/src/marketplace.js

## 2. Registration and sessions

**Does typing a university email prove eligibility?** No. Checking the domain filters input. Email verification provides evidence of mailbox access. It does not prove current enrolment.

**How does a password reset protect privacy?** The service gives a consistent response for eligible addresses so the message does not reveal whether the account exists.

**Why might a refresh sign someone out?** The local client keeps authentication in memory. A new document loses that state. We need to test navigation in a browser.

Evidence — src/services/auth/index.js and src/config/index.js

## 3. Profiles and Firestore

**How is a profile linked to a login?** The trusted function takes the UID from Firebase's authenticated request. The browser sends no chosen UID.

**What happens on a second profile request?** An existing matching profile is preserved. Repeating a successful request should not create duplicate records.

**Who can read a profile under the proposed rules?** A verified UPSA email holder who knows the UID can fetch a minimal profile, including another student's. The document must contain only the index number and two timestamps. Listing profiles and direct client writes are denied. Confirm that peer visibility is intended before release.

**Why reject a document with an extra private field?** A permitted Firestore document read returns the entire record. The rule rejects the read to avoid exposing the extra field.

Evidence — functions/src/auth/student-profile.js and firebase/firestore.rules on security/student-profile-rules

## 4. Administrator access

**Can a student become an administrator by changing a form field?** The backend checks an admin claim in the authenticated token and confirms it against the current account.

**Why check twice?** A previously issued token may outlive a role change. The account check catches removed privileges and disabled accounts.

Evidence — functions/src/admin/require-admin.js

## 5. ID verification and Storage

**Why have both email and ID verification?** Mailbox access and an administrator's ID decision answer different questions. Restricted operations such as creating a listing also check the matching profile, approval and cleanup status.

**How can an administrator review an image when Storage denies direct access?** The review function checks administrator access before retrieving the image. Direct browser access to Storage is closed.

**Can you guarantee uploaded images are safe?** No. Size and file structure checks reject some invalid files. Full decoding and content safety still need review before accepting real uploads.

Evidence — firebase/storage.rules, functions/src/images.js and functions/src/verification/index.js

## 6. Listings and messaging

**What stops one student editing another student's listing?** The backend compares the stored owner's UID with the authenticated caller's UID before making the edit.

**Can someone read messages by guessing a conversation ID?** The service checks the caller against the buyer and seller recorded for that conversation. Knowing the ID gives no permission.

**Are messages end-to-end encrypted?** The code demonstrates participant access checks. That does not establish end-to-end encryption.

Evidence — functions/src/listings/index.js and functions/src/messaging/index.js

## 7. Reports and deletion

**Who handles a report?** A student submits it. An administrator reviews the queue and records a decision to resolve or dismiss it.

**Why might deletion pause?** An unresolved report may need evidence. The administrator can resolve the blocker and retry the request. Final retention policies still require review.

Evidence — functions/src/reports/index.js and functions/src/account/index.js

## 8. Integration and testing

**Why use an integration branch?** It lets us combine related changes and test them together before changing main.

**Give an example of a merge conflict.** Two branches changed the Cloud Functions entry point. With AI assistance we kept the marketplace, maintenance and profile exports. A load check confirmed all three were functions. Their behaviour needs separate tests.

**What does a passing denial test mean?** The request failed as expected for that scenario. We also need allowed cases to catch rules that block everyone.

**What did the unit tests cover?** Email input handling and image checks. Those tests alone cannot establish that the complete browser flow works.

**What is the difference between the snapshot and final integration?** The snapshot copies selected older commits into a temporary test project. Final integration must exercise the actual combined code without replacing it with pinned copies.

Evidence — tests/unit, tests/integration, tests/security, tests/e2e and docs/TEST_REGISTER.md

## 9. AI assistance and release

**How did you use AI?** AI assisted with environment setup, implementation, tests, documentation and conflict resolution. I ran the Git steps. I can explain the decisions and show which checks were performed. Adapt this answer to your actual contribution.

**What remains before an online demonstration?** Complete the combined emulator checks and browser walkthrough. Review local-only safeguards, permissions, indexes and file handling before configuring a separate approved online environment. Local results cannot establish online readiness.
