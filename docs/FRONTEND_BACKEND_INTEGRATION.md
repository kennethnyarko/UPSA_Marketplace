# UPSA Marketplace frontend integration guide

## What you can connect

Start with sign-in and sign-out. Use one browser tab for the entire local session. Firebase Auth keeps the session in memory, so reloading or navigating to another HTML document clears it. Keep the signed-in view in the same document during this test. If you reload, sign in again.

| Component | Source reviewed | Availability |
|---|---|---|
| Local Firebase clients | [PR #2](https://github.com/kennethnyarko/UPSA_Marketplace/pull/2), `a9ecafa` | Included in the authentication branch |
| Authentication | [PR #3](https://github.com/kennethnyarko/UPSA_Marketplace/pull/3), `ce38047` | Browser functions in `src/services/auth/index.js` |
| Student profile | [PR #4](https://github.com/kennethnyarko/UPSA_Marketplace/pull/4), `e8cd00b` | Separate trusted Function. Browser integration pending |

Check that your checkout includes the authentication implementation before importing it. The profile branch alone has a placeholder authentication file. The code below illustrates service calls for a future page. No page has been wired up by this guide.

## Local setup

Use synthetic accounts only on `demo-upsa-marketplace`. From the repository root, run `npm run emulators` only if the suite is stopped. If it is already running, use `npm run build` to refresh the static files after source changes. Open [local Hosting](http://127.0.0.1:5005/) or use http://localhost:5005. The [Emulator UI](http://127.0.0.1:4000/) is for development checks.

Use a browser module loaded with `type="module"`. Import the service from the served path below. Avoid initializing another Firebase app. Never put credentials, action codes or full email addresses in logs or screenshots.

## First sign-in example

Pass the form values into this handler. Supply a status element with `role="status"`. The state names below are for the interface only.

```js
import { loginStudent, getMarketplaceAccess } from "/services/auth/index.js";

async function signIn(email, password, status) {
  const environment = "local";
  status.textContent = "Signing in…";
  const result = await loginStudent({ environment, email, password });
  if (!result.ok) {
    status.textContent = "Could not sign in. Check your UPSA email and password.";
    return;
  }

  const { state } = await getMarketplaceAccess({ environment });
  const messages = {
    "signed-out": "Please sign in again.",
    "email-unverified": "Verify your UPSA email to continue.",
    "ineligible-email": "Use your UPSA student email.",
    "read-only-eligible": "UPSA email verified.",
    unavailable: "Could not check access. Please try again."
  };
  status.textContent = messages[state] ?? messages.unavailable;
}
```

Disable duplicate submissions while waiting. Restore the controls in a `finally` block. If a request fails, clear any stale protected content and show a text error with a retry option. Only show an empty listings message after an authorized query succeeds with no results.

## Service calls by screen

All asynchronous calls take one object. Include `environment: "local"` in every object. Await each call before showing success. Failures return `{ ok: false, code }` except for the state lookup. The synchronous email helper takes a string.

| Screen or action | Call and additional inputs | What to do with the result |
|---|---|---|
| Email field | `normalizeStudentEmail(email)` | A normalized address or `null`. The domain must be exactly `upsamail.edu.gh`. Preserve password characters as entered. |
| Sign up | `registerStudent` with `email, password` | On `ok`, the user is signed in. If `emailVerified` is false, request verification separately. Never register again to resend a link. |
| Sign in | `loginStudent` with `email, password` | On `ok`, check access as shown above. |
| Send or resend verification | `requestStudentEmailVerification` | If `ok && linkRequested`, ask the user to check the verification link. If already verified, no new link is requested. |
| “I verified my email” | `refreshStudentEmailStatus` | Check `ok` and `emailVerified`. If false, keep the verification prompt. On success, check access again. |
| Forgot password | `requestStudentPasswordReset` with `email` | On `ok`, show “If an account exists, check your email.” This avoids confirming account existence. |
| Custom reset form | `confirmStudentPasswordReset` with `code, newPassword` | Only if the form receives the Firebase reset link's `oobCode`. On `ok`, ask the student to sign in. Never reuse a code already applied by Firebase's handler. |
| Sign out | `logoutStudent` | On `ok`, clear private screen data and show sign-in. If it fails, offer retry without claiming the session ended. |
| Access check | `getMarketplaceAccess` | Returns `{ state }`. Only `read-only-eligible` indicates a verified UPSA email. Never infer ID approval or write access. |

### Safe error messages

| Code | Suggested text |
|---|---|
| `invalid-email` | Enter a valid UPSA student email. |
| `invalid-password` | Check the password and try again. |
| `registration-failed` | Could not create an account. Try signing in or resetting your password. |
| `login-failed` | Could not sign in. Check your email and password. |
| `logout-failed` | Could not sign out. Please retry. |
| `sign-in-required` | Please sign in again. |
| `verification-failed` | Could not confirm verification. Please retry. |
| `reset-request-failed` | Could not request a reset. Please retry. |
| `invalid-reset-link` | Request a new password reset link. |
| `reset-failed` | Could not reset the password. Please retry. |

## Profile integration still pending

The backend service owner will connect the callable `ensureStudentProfile` after a verified session refresh. The callable takes only `{}`. Firebase supplies the identity. Never send a UID, index number, role or approval flag. A result of `{ created: true }` means the profile was created. A result of `{ created: false }` means an existing matching profile was preserved. On failure, keep the profile unavailable and offer sign-in or retry as appropriate. Do not write directly to Firestore.

The current Rules deny direct database and file access. The interface cannot enforce authorization. Listing reads, ID approval, listing creation, messaging and reporting require their own backend permissions and tests.

## Joint checks before calling a screen complete

1. Register a synthetic UPSA address and verify that the screen remains restricted. Try a different domain and check the text error.
2. Use the local Auth emulator's verification link in a separate tab. Return to the original tab, refresh status and confirm email eligibility only.
3. Sign out, retry with a wrong password, then sign in correctly. Confirm that private content disappears after logout.
4. Use the local reset link once. Confirm the old password fails and the new password works. Never put the emulator inbox API in browser code.
5. Record actual results in `docs/TEST_REGISTER.md`. These page checks are pending. The existing automated service tests do not establish browser integration.
