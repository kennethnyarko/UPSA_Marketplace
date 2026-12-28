import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword } from "firebase/auth";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";

const require = createRequire(new URL("../../functions/package.json", import.meta.url));
const admin = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const projectId = "demo-upsa-marketplace";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
assert.ok(["127.0.0.1:8080", "127.0.0.1:18080"].includes(process.env.FIRESTORE_EMULATOR_HOST));
const backend = admin.initializeApp({ projectId });
const accounts = require("firebase-admin/auth").getAuth(backend);
const db = getFirestore(backend);
after(() => admin.deleteApp(backend));

async function client(t, domain, verified = true) {
  const app = initializeApp({ projectId, apiKey: "demo-only" }, randomUUID());
  t.after(() => deleteApp(app));
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  const functions = getFunctions(app);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  const call = httpsCallable(functions, "ensureStudentProfile");
  if (!domain) return { call };

  const indexNumber = "synthetic-" + randomUUID();
  const email = indexNumber + "@" + domain;
  const password = randomUUID();
  const { uid } = await accounts.createUser({ email, password, emailVerified: verified });
  const profile = db.collection("users").doc(uid);
  t.after(async () => {
    await Promise.all([profile.delete(), accounts.deleteUser(uid)]);
  });
  await signInWithEmailAndPassword(auth, email, password);
  return { call, uid, profile, indexNumber };
}

const domain = "upsamail.edu.gh";

test("Reject an anonymous caller", async t => {
  const { call } = await client(t);
  await assert.rejects(call({}), { code: "functions/unauthenticated" });
});

for (const [name, host, verified] of [
  ["unverified UPSA", domain, false],
  ["verified outside domain", domain + ".invalid", true],
]) {
  test("Reject " + name, async t => {
    const { call, profile } = await client(t, host, verified);
    await assert.rejects(call({}), { code: "functions/permission-denied" });
    assert.equal((await profile.get()).exists, false);
  });
}

test("Reject identity overrides and malformed input", async t => {
  const { call, profile } = await client(t, domain);
  for (const input of [{ uid: "other" }, { indexNumber: "other" }, { approved: true }, [], "bad"]) {
    await assert.rejects(call(input), { code: "functions/invalid-argument" });
  }
  assert.equal((await profile.get()).exists, false);
});

test("Reject a stale verified token after account disablement", async t => {
  const { call, uid, profile } = await client(t, domain);
  await accounts.updateUser(uid, { disabled: true });
  await assert.rejects(call({}), { code: "functions/permission-denied" });
  assert.equal((await profile.get()).exists, false);
});

test("Concurrent calls create one minimal profile and retries leave timestamps intact", async t => {
  const { call, profile, indexNumber } = await client(t, domain);
  const results = await Promise.all([call({}), call({})]);
  assert.deepEqual(results.map(r => r.data.created).sort(), [false, true]);
  const original = (await profile.get()).data();
  assert.deepEqual(Object.keys(original).sort(), ["createdAt", "indexNumber", "updatedAt"]);
  assert.equal(original.indexNumber, indexNumber);
  assert.ok(original.createdAt instanceof Timestamp);
  assert.ok(original.updatedAt.isEqual(original.createdAt));
  assert.deepEqual((await call({})).data, { created: false });
  assert.deepEqual((await profile.get()).data(), original);
});

test("A conflicting existing profile is never silently replaced", async t => {
  const { call, profile } = await client(t, domain);
  const time = Timestamp.fromMillis(1000);
  const existing = { indexNumber: "synthetic-other", createdAt: time, updatedAt: time };
  await profile.create(existing);
  await assert.rejects(call({}), { code: "functions/failed-precondition" });
  assert.deepEqual((await profile.get()).data(), existing);
});
