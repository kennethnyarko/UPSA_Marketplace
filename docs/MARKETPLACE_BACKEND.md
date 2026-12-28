# Local marketplace service handoff

## Integration boundary

The review branches have not been merged here. This checkout contains the marketplace callable, local admin guard and browser adapter. The combined rehearsal uses the following exact versions of earlier work.

| Dependency | Commit | Required during integration |
|---|---|---|
| Browser Auth, SDK and build | `ce38047` | Keep the service exports, SDK vendor copy and explicit local configuration. |
| Profile creation | `e8cd00b` | Keep the `ensureStudentProfile` export in `functions/src/index.js` alongside `marketplace` and `maintainVerification`. |
| Profile read rules and security tests | `74b1191` | Keep the verified single-profile reads. All other records and Storage objects remain closed to direct clients. |
| Previous frontend guide | `a37b1b9` | Follow its Auth contract. The profile adapter described here supersedes its pending integration note once combined. |

During review preserve each branch's entries in the test register. Do not discard one side of an overlapping documentation change. After reviewed integration, rerun the suite on the resulting tree without the pinned copies. The snapshot is a rehearsal only.

## Browser calls

Use a native browser module with the local Hosting build. After the verification link is applied and the student has signed in, call the following. The service refreshes the email claim. The caller never passes profile fields.

```js
import { ensureMyStudentProfile, callMarketplace } from "/services/functions/marketplace.js";

const environment = "local";
const profile = await ensureMyStudentProfile({ environment });
if (profile.ok) {
  const status = await callMarketplace({ environment, action: "verificationStatus" });
  // Check status.ok before displaying status.data.state.
}
```

Successful calls return `{ ok: true, data }`. On failure inspect `code` with `ok: false`. For `verification-required` or `unauthenticated`, check sign-in and email status. For `permission-denied`, hide protected content. For `invalid-argument`, review form input. For `failed-precondition`, `already-exists` or `not-found`, refresh the current record. For `unavailable`, show a retry option. After a timeout, check current state before repeating a write. Never show an operation as completed based only on a button click.

All following action inputs go in the `input` object. Omit optional fields rather than passing null. No input defaults to an empty object. Paged responses have `items` and `next`. Pass the entire non-null `next` as `cursor` to the same action with the same filters. Dates in service responses use Unix milliseconds. Firestore stores timestamps internally.

| Action | Input | Result |
|---|---|---|
| verificationStatus | none | Own state and attempt count, plus applicable feedback. Show the approved support contact after lockout. |
| submitId | image | pending_review after a successful upload and finalization |
| myVerificationAudit | optional cursor | Own decision history |
| reviewQueue | optional cursor | Pending reviews for an administrator |
| reviewImage | studentUid, submissionId | Private image, contentType and indexNumber for the reviewer |
| decideVerification | studentUid, submissionId, decision and applicable rejection fields | decision and cleanupPending. Show approval only after clearance. |
| createDraft | title, description, type, categoryId, optional pricePesewas | listingId |
| editListing | listingId and complete editable draft content | status |
| addListingImage | listingId, image | imageId |
| publishListing / closeListing | listingId | status |
| browse | optional categoryId and cursor | 20 active listings per page |
| myListings | optional cursor | Own listings |
| listing | listingId | Listing details |
| listingImage | listingId, imageId | Authorized image and contentType |
| removeListing | listingId, removalReasonCode, optional removalNote | Administrator removal status |
| startConversation | listingId | New or existing conversationId |
| inbox | optional cursor | Participant's threads |
| messages | conversationId, optional cursor | Newest first. Render as text only. |
| sendMessage | conversationId, text | messageId |
| submitReport | targetType, targetId, reasonCode, optional explanation | reportId |
| myReports / reportQueue | optional cursor | Own report statuses or administrator queue |
| decideReport | reportId, status, optional resolutionNote | resolved or dismissed |
| requestDeletion / deletionStatus | none | Own request status while signed in |
| deletionQueue | optional cursor | Administrator work queue |
| processDeletion | studentUid | status, currentStep and retryCount. Retry the same request after resolving a blocker. |

Use [the data model](DATA_MODEL.md) for exact types, category and reason values. Use approved or rejected decisions. A rejection needs rejectionReasonCode and only the other reason requires rejectionExplanation. Images are raw base64 strings without a data URL prefix. Handle private images in memory only. Never cache, log or display them outside the approved review screen. Use fake data only.

## Running the combined check

Use Node 22, Java and the existing local project dependencies. The test harness needs the three pinned commits and free loopback ports 9099, 18080, 19150, 9199, 5001, 5005 and Firebase helper ports. It does not stop services owned by other processes.

```sh
node scripts/check-backend-snapshot.mjs
```

The script copies selected sources into a temporary directory, uses installed dependencies, adjusts the isolated Firestore port, builds the browser modules and runs tests sequentially. It does not switch branches or update Git. The local suites use synthetic information. Never reuse this test-only environment for real accounts.

## Operating limits before staging

- The SDK integration test runs in Node with a simulated browser origin. Test page navigation, accessibility, sign-out, session loss on reload and real browser uploads separately.
- The emulator does not prove hosted index coverage, quotas or delivery of real emails. No staging project is configured.
- The 5 MiB single-image limit uses binary units. Structure checks cover PNG chunks and JPEG headers. Before accepting real files, review complete decoding, content safety, orphan cleanup and transport limits.
- The scheduled handler is configured every 15 minutes. Its retry and expiry logic was invoked in tests. Confirm the scheduler, alert delivery and recovery under real operational conditions before release.
- Deletion pauses where unresolved report evidence requires review. The admin must resolve the case and retry. Confirm final retention policies and a process for reviewing stuck or interrupted operations before real use.
- No real student information, production credentials, or automatic deployments are authorized.
