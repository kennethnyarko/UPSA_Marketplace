import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getFirebaseClients } from "../../dist/config/index.js";
import { registerStudent, logoutStudent, loginStudent,
  requestStudentEmailVerification, refreshStudentEmailStatus } from "../../dist/services/auth/index.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";
import { applyActionCode, deleteUser, getIdTokenResult, signInWithEmailAndPassword }
  from "../../dist/vendor/firebase-auth.js";

const local = { environment: "local" };
const credentials = { ...local, email: `synthetic-${randomUUID()}@upsamail.edu.gh`, password: randomUUID() };

test("Verification fails closed without local Hosting", async () => {
  for (const operation of [requestStudentEmailVerification, refreshStudentEmailStatus]) {
    assert.deepEqual(await operation(local), { ok: false, code: "verification-failed" });
  }
});

test("Verify a synthetic UPSA address using the local Auth emulator", async (t) => {
  globalThis.location = new URL("http://127.0.0.1:5005");
  const { auth } = await getFirebaseClients("local");
  let created = false;
  t.after(async () => {
    try {
      if (created) {
        const { user } = await signInWithEmailAndPassword(auth, credentials.email, credentials.password);
        await deleteUser(user);
      }
    } finally {
      await deleteApp(auth.app);
      delete globalThis.location;
    }
  });
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, 9099);
  const denied = { ok: false, code: "sign-in-required" };
  assert.deepEqual(await requestStudentEmailVerification(local), denied);
  assert.deepEqual(await refreshStudentEmailStatus(local), denied);
  created = (await registerStudent(credentials)).ok;
  assert.equal(created, true);
  assert.deepEqual(await requestStudentEmailVerification(local),
    { ok: true, emailVerified: false, linkRequested: true });
  assert.deepEqual(await refreshStudentEmailStatus(local),
    { ok: true, emailVerified: false, linkRequested: false });

  // Test-only emulator inbox. Never expose action codes to browser services or logs.
  const response = await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-upsa-marketplace/oobCodes");
  assert.equal(response.ok, true);
  const { oobCodes } = await response.json();
  const link = oobCodes.find(item => item.email === credentials.email && item.requestType === "VERIFY_EMAIL");
  assert.ok(link?.oobCode);
  await applyActionCode(auth, link.oobCode);
  const verified = { ok: true, emailVerified: true, linkRequested: false };
  assert.deepEqual(await refreshStudentEmailStatus(local), verified);
  assert.equal((await getIdTokenResult(auth.currentUser)).claims.email_verified, true);
  assert.deepEqual(await requestStudentEmailVerification(local), verified);
  await assert.rejects(applyActionCode(auth, link.oobCode), { code: "auth/invalid-action-code" });
  assert.equal((await logoutStudent(local)).ok, true);
  assert.deepEqual(await refreshStudentEmailStatus(local), denied);
  assert.deepEqual(await loginStudent(credentials), { ok: true, emailVerified: true });
});
