import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getFirebaseClients } from "../../dist/config/index.js";
import {
  registerStudent, logoutStudent, loginStudent,
  requestStudentPasswordReset, confirmStudentPasswordReset,
} from "../../dist/services/auth/index.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";
import { deleteUser, signInWithEmailAndPassword } from "../../dist/vendor/firebase-auth.js";

const local = { environment: "local" };
const email = `synthetic-${randomUUID()}@upsamail.edu.gh`;
const password = randomUUID();
const newPassword = randomUUID();
const invalidLink = { ok: false, code: "invalid-reset-link" };

test("Reject invalid reset inputs before contacting Auth", async () => {
  assert.deepEqual(await requestStudentPasswordReset({ ...local, email: "test@example.invalid" }),
    { ok: false, code: "invalid-email" });
  assert.deepEqual(await confirmStudentPasswordReset({ ...local, newPassword }), invalidLink);
  assert.deepEqual(await confirmStudentPasswordReset({ ...local, code: "unused", newPassword: " " }),
    { ok: false, code: "invalid-password" });
});

test("Reset operations fail outside the local Hosting origin", async () => {
  assert.deepEqual(await requestStudentPasswordReset({ ...local, email }),
    { ok: false, code: "reset-request-failed" });
  assert.deepEqual(await confirmStudentPasswordReset({ ...local, code: "unused", newPassword }),
    { ok: false, code: "reset-failed" });
});

test("Recover a synthetic account once without disclosing account existence", async (t) => {
  globalThis.location = new URL("http://127.0.0.1:5005");
  const { auth } = await getFirebaseClients("local");
  let uid;
  let cleanupPassword = password;
  t.after(async () => {
    try {
      if (uid) {
        const { user } = await signInWithEmailAndPassword(auth, email, cleanupPassword);
        assert.equal(user.uid, uid);
        await deleteUser(user);
      }
    } finally {
      await deleteApp(auth.app);
      delete globalThis.location;
    }
  });
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, 9099);
  assert.equal((await registerStudent({ ...local, email, password })).ok, true);
  uid = auth.currentUser.uid;
  assert.equal((await logoutStudent(local)).ok, true);

  const missing = await requestStudentPasswordReset({ ...local, email: "missing-" + email });
  const known = await requestStudentPasswordReset({
    ...local, email: " " + email.replace("upsamail.edu.gh", "UPSAMAIL.EDU.GH") + " ",
  });
  assert.deepEqual(known, { ok: true });
  assert.deepEqual(missing, known);
  assert.deepEqual(await confirmStudentPasswordReset({ ...local, code: randomUUID(), newPassword }), invalidLink);

  // Only tests access the emulator inbox. Never print codes or reset URLs.
  const response = await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-upsa-marketplace/oobCodes");
  assert.equal(response.ok, true);
  const { oobCodes } = await response.json();
  const code = oobCodes.find(item => item.email === email && item.requestType === "PASSWORD_RESET")?.oobCode;
  assert.ok(code);
  const result = await confirmStudentPasswordReset({ ...local, code, newPassword });
  if (result.ok) cleanupPassword = newPassword;
  assert.deepEqual(result, { ok: true });
  assert.equal(auth.currentUser, null);
  assert.deepEqual(await confirmStudentPasswordReset({ ...local, code, newPassword: randomUUID() }), invalidLink);
  assert.deepEqual(await loginStudent({ ...local, email, password }), { ok: false, code: "login-failed" });
  assert.equal(auth.currentUser, null);
  assert.equal((await loginStudent({ ...local, email, password: newPassword })).ok, true);
  assert.equal(auth.currentUser.uid, uid);
});
