# UPSA Marketplace frontend integration guide

## What you can connect

Start with sign-in and sign-out. Use one browser tab for the entire local session. Firebase Auth keeps the session in memory, so reloading or navigating to another HTML document clears it. Keep the signed-in view in the same document during this test. If you reload, sign in again.

| Component | Source reviewed | Availability |
|---|---|---|
| Local Firebase clients | [PR #2](https://github.com/kennethnyarko/UPSA_Marketplace/pull/2), `a9ecafa` | Included in the authentication branch |
| Authentication | [PR #3](https://github.com/kennethnyarko/UPSA_Marketplace/pull/3), `ce38047` | Browser functions in `src/services/auth/index.js` |
| Student profile | [PR #4](https://github.com/kennethnyarko/UPSA_Marketplace/pull/4), `e8cd00b` | Service available on integration/backend. Page testing pending |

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

## Connect the student profile after sign-in

On `integration/backend`, call the adapter from the same browser document after sign-in.

```js
import { ensureMyStudentProfile } from "/services/functions/marketplace.js";

const result = await ensureMyStudentProfile({ environment: "local" });
```

The adapter refreshes email verification and calls `ensureStudentProfile` with an empty object. Firebase supplies the identity. Never send a UID, index number, role or approval flag.

- If `result.ok` is true, `result.data.created` is true for a new profile and false for an existing matching one. Neither outcome grants ID approval.
- For `verification-required`, ask the student to check their sign-in and email verification. For `unauthenticated`, offer sign-in. For `permission-denied`, keep access restricted. For other errors, keep the profile unavailable and offer a retry without showing raw error details.

Verified UPSA email holders can fetch a single minimal profile by UID, including a peer's index number and timestamps. Direct profile listing and writes, other direct database access and direct Storage access are denied. Use the [marketplace service guide](MARKETPLACE_BACKEND.md) for ID review, listings, messages and reports.

## Joint checks before calling a screen complete

1. Register a synthetic UPSA address and verify that the screen remains restricted. Try a different domain and check the text error.
2. Use the local Auth emulator's verification link in a separate tab. Return to the original tab, refresh status and confirm email eligibility only.
3. Sign out, retry with a wrong password, then sign in correctly. Confirm that private content disappears after logout.
4. Use the local reset link once. Confirm the old password fails and the new password works. Never put the emulator inbox API in browser code.
5. With a verified synthetic account, call the profile adapter twice. Confirm that a new profile is created only once. Check that an unverified account stays restricted.
6. Record actual results in `docs/TEST_REGISTER.md`. These page checks are pending. The existing automated service tests do not establish browser integration.
