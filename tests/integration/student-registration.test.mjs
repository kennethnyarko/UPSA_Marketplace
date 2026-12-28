import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerStudent } from "../../dist/services/auth/index.js";
import { getFirebaseClients } from "../../dist/config/index.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";
import { deleteUser, reload } from "../../dist/vendor/firebase-auth.js";

const credentials = {
  environment: "local",
  email: `synthetic-${randomUUID()}@upsamail.edu.gh`,
  password: randomUUID(),
};

test("Reject invalid registration inputs before SDK initialization", async () => {
  for (const email of ["", "demo@example.invalid", "demo@upsamail.edu.gh.fake"]) {
    assert.deepEqual(await registerStudent({ ...credentials, email }), {
      ok: false, code: "invalid-email",
    });
  }
  for (const password of [undefined, "   ", 123]) {
    assert.deepEqual(await registerStudent({ ...credentials, password }), {
      ok: false, code: "invalid-password",
    });
  }
});

test("Reject registration outside local Hosting", async () => {
  assert.deepEqual(await registerStudent(credentials), { ok: false, code: "registration-failed" });
});

test("Local signup, password rejection, unverified session and duplicate handling", async (t) => {
  globalThis.location = new URL("http://127.0.0.1:5005");
  t.after(() => { delete globalThis.location; });
  const { auth } = await getFirebaseClients("local");
  t.after(async () => {
    try {
      if (auth.currentUser?.email === credentials.email) await deleteUser(auth.currentUser);
    } finally {
      await deleteApp(auth.app);
    }
  });
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, 9099);
  assert.equal(auth.currentUser, null);

  assert.deepEqual(await registerStudent({ ...credentials, password: "x" }),
    { ok: false, code: "invalid-password" });
  assert.equal(auth.currentUser, null);

  const email = " " + credentials.email.replace("upsamail.edu.gh", "UPSAMAIL.EDU.GH") + " ";
  assert.deepEqual(await registerStudent({ ...credentials, email }),
    { ok: true, emailVerified: false });
  const user = auth.currentUser;
  await reload(user);
  assert.equal(user.email, credentials.email);
  assert.equal(user.emailVerified, false);
  assert.deepEqual(await registerStudent(credentials), { ok: false, code: "registration-failed" });
  assert.equal(auth.currentUser.uid, user.uid);
});
