# Administrator foundation

## Who may be an administrator

Only named, trusted project administrators designated through the project owner’s approved process may receive administrator access. For MVP, designated administrators are also ID reviewers.

## Authorization lifecycle

Administrator identity is represented using Firebase Authentication Custom Claims. Claims are assigned or revoked only through a trusted owner-controlled administrative process, never from browser code. Record who authorized the change and when through the approved project administration process; do not add public admin fields to student profiles.

The specific person(s) and account-management procedure must be set by the project owner before staging/production use. No admin claim is granted by this foundation.

## Capabilities and limits

Administrators may review verification submissions, record decisions/reasons, handle reports, and remove listings as approved. Each action is authorized server-side and checked against current workflow state. Administrators do not automatically receive general access to private student conversations. Reports do not automatically suspend accounts. Admin access to student-ID images is limited to authorized review while needed.

## Revocation and account safety

The project owner must remove claims promptly when an administrator leaves or loses authorization. Test that a user without a valid claim cannot access administrative Functions even if the UI is manipulated. Do not share admin passwords or service accounts.

## Local operator procedure

Use only synthetic accounts in the local Auth emulator. The operator must control the development machine. Keep the approved reviewer roster outside the application. The operator label below is an audit annotation, not proof of identity. Anyone with access to the emulator can change its test data. Never use this procedure for staging or production.

1. Record the owner's authorization and verify the intended synthetic account UID against the local roster. The script requires a target UID beginning with `synthetic-admin-` and a synthetic operator label beginning with `synthetic-owner-`. The UID prefix alone grants no privileges.
2. While Auth is running on loopback port 9099, use the repository root and Node 22. Replace the example labels with the approved synthetic identifiers. Execute only the intended action.

```sh
export GCLOUD_PROJECT=demo-upsa-marketplace
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
node scripts/local-admin-claim.mjs grant synthetic-admin-reviewer01 synthetic-owner-test
```

3. Save the confirmed output with the owner approval in a restricted operator record outside Git. It contains the synthetic operator, target, action, time and result. Serialize changes so two operators cannot overwrite other claims. An unconfirmed result requires a fresh account check.
4. After a grant, refresh the ID token or sign in again. Stale sessions without the claim must be denied.
5. For removal, immediately run the following in the same configured shell. Preserve the result and confirm the old session is denied.

```sh
node scripts/local-admin-claim.mjs revoke synthetic-admin-reviewer01 synthetic-owner-test
```

### Backend integration

Use `await requireAdmin(request)` from `functions/src/admin/require-admin.js` inside a trusted Firebase callable, passing the full callable request. It returns the administrator UID after checking the token and the current Auth record. It denies missing, disabled, deleted and revoked accounts. If the account check is unavailable, stop the action. Each feature must additionally check the target, workflow state and input, and audit its own action. Never expose the operator script through a callable. This helper alone exposes no administrator endpoint.
