import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword } from "firebase/auth";
import { localAuth } from "../../functions/src/admin/local-auth.js";
import { requireAdmin } from "../../functions/src/admin/require-admin.js";

const script = fileURLToPath(new URL("../../scripts/local-admin-claim.mjs", import.meta.url));
const operator = "synthetic-owner-test";
const denied = { code: "permission-denied" };

function run(action, uid, overrides = {}) {
  const result = spawnSync(process.execPath, [script, action, uid, operator], {
    encoding: "utf8", env: { ...process.env, ...overrides }, timeout: 10000,
  });
  assert.ifError(result.error);
  return result;
}

test("Refuse missing caller and ignore role fields in submitted data", async () => {
  const data = { admin: true, isAdmin: true };
  await assert.rejects(requireAdmin({ data }), { code: "unauthenticated" });
  await assert.rejects(requireAdmin({ auth: { uid: "synthetic", token: {} }, data }), denied);
  await assert.rejects(requireAdmin({ auth: { uid: "synthetic", token: { admin: "true" } } }), denied);
});

test("Local tool refuses wrong environment, arbitrary accounts and invalid operations", () => {
  assert.equal(run("grant", "synthetic-admin-test", { FIREBASE_AUTH_EMULATOR_HOST: "" }).status, 1);
  assert.equal(run("grant", "synthetic-admin-test", { GCLOUD_PROJECT: "" }).status, 1);
  assert.match(run("grant", "synthetic-student").stderr, /Expected/);
  assert.match(run("promote", "synthetic-admin-test").stderr, /Expected/);
});

test("Actual emulator claims require a fresh token and current administrator status", async t => {
  const accounts = localAuth();
  const uid = "synthetic-admin-" + randomUUID();
  const email = uid + "@example.invalid";
  const password = randomUUID();
  const app = initializeApp({ projectId: "demo-upsa-marketplace", apiKey: "demo-only" });
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  await accounts.createUser({ uid, email, password });
  t.after(async () => {
    await deleteApp(app);
    await accounts.deleteUser(uid).catch(error => {
      if (error.code !== "auth/user-not-found") throw error;
    });
  });
  await accounts.setCustomUserClaims(uid, { testMarker: true });
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  // Reproduce the verified auth context supplied by Firebase callable middleware.
  async function request() {
    const token = await accounts.verifyIdToken(await user.getIdToken(true));
    return { auth: { uid: token.uid, token }, data: { admin: true } };
  }
  function change(action) {
    const result = run(action, uid);
    assert.equal(result.status, 0, result.stderr);
    const record = JSON.parse(result.stdout);
    assert.deepEqual([record.operator, record.target, record.action, record.result],
      [operator, uid, action, "confirmed"]);
    assert.ok(Number.isFinite(Date.parse(record.at)));
  }

  const original = await request();
  await assert.rejects(requireAdmin(original), denied);
  change("grant");
  await assert.rejects(requireAdmin(original), denied);
  const granted = await request();
  assert.equal(await requireAdmin(granted), uid);
  change("revoke");
  await assert.rejects(requireAdmin(granted), denied);
  await assert.rejects(requireAdmin(await request()), denied);
  assert.deepEqual((await accounts.getUser(uid)).customClaims, { testMarker: true });

  change("grant");
  const active = await request();
  await accounts.updateUser(uid, { disabled: true });
  await assert.rejects(requireAdmin(active), denied);
  assert.equal(run("grant", uid).status, 1);
  change("revoke");
  await accounts.deleteUser(uid);
  await assert.rejects(requireAdmin(active), denied);
});
