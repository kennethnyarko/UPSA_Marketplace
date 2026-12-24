import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loginStudent, logoutStudent, registerStudent } from "../../dist/services/auth/index.js";
import { getFirebaseClients } from "../../dist/config/index.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";
import { deleteUser, signInWithEmailAndPassword } from "../../dist/vendor/firebase-auth.js";

const local = { environment: "local" };
const credentials = {
  ...local,
  email: `synthetic-${randomUUID()}@upsamail.edu.gh`,
  password: " " + randomUUID() + " ",
};

test("Reject non-UPSA email and blank passwords before contacting Auth", async () => {
  assert.deepEqual(await loginStudent({ ...credentials, email: "demo@example.invalid" }),
    { ok: false, code: "invalid-email" });
  assert.deepEqual(await loginStudent({ ...credentials, password: "   " }),
    { ok: false, code: "invalid-password" });
});

test("Login and logout cannot report success outside local Hosting", async () => {
  assert.deepEqual(await loginStudent(credentials), { ok: false, code: "login-failed" });
  assert.deepEqual(await logoutStudent(local), { ok: false, code: "logout-failed" });
});

test("Local student session lifecycle", async (t) => {
  globalThis.location = new URL("http://127.0.0.1:5005");
  t.after(() => { delete globalThis.location; });
  const { auth } = await getFirebaseClients("local");
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, 9099);
  assert.equal((await registerStudent(credentials)).ok, true);
  const uid = auth.currentUser.uid;
  t.after(async () => {
    const { user } = await signInWithEmailAndPassword(auth, credentials.email, credentials.password);
    assert.equal(user.uid, uid);
    await deleteUser(user);
    await deleteApp(auth.app);
  });

  await t.test("Logout clears the session and is safe to repeat", async () => {
    for (let i = 0; i < 2; i++) {
      assert.deepEqual(await logoutStudent(local), { ok: true });
      assert.equal(auth.currentUser, null);
    }
  });

  await t.test("Wrong password and missing account give the same response and no session", async () => {
    for (const override of [{ password: randomUUID() }, { email: "missing-" + credentials.email }]) {
      assert.deepEqual(await loginStudent({ ...credentials, ...override }),
        { ok: false, code: "login-failed" });
      assert.equal(auth.currentUser, null);
    }
  });

  await t.test("Valid login restores the original unverified account until logout", async () => {
    const email = " " + credentials.email.replace("upsamail.edu.gh", "UPSAMAIL.EDU.GH") + " ";
    assert.deepEqual(await loginStudent({ ...credentials, email }), { ok: true, emailVerified: false });
    assert.equal(auth.currentUser.uid, uid);
    assert.deepEqual(await logoutStudent(local), { ok: true });
    assert.equal(auth.currentUser, null);
  });
});
