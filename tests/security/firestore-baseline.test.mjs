import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

let environment;

before(async () => {
  const rules = await readFile(
    new URL("../../firebase/firestore.rules", import.meta.url),
    "utf8"
  );
  environment = await initializeTestEnvironment({
    projectId: "demo-upsa-marketplace",
    firestore: { host: "127.0.0.1", port: process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:18080" ? 18080 : 8080, rules },
  });
});

after(() => environment?.cleanup());

function profile() {
  return {
    indexNumber: "synthetic01",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

const operations = {
  read: (ref) => getDoc(ref),
  create: (ref) => setDoc(ref, profile()),
  update: (ref) => updateDoc(ref, { updatedAt: serverTimestamp() }),
  delete: (ref) => deleteDoc(ref),
};

const callers = {
  "Signed-out visitor": () => environment.unauthenticatedContext(),
  "Signed-in owner": (uid) => environment.authenticatedContext(uid),
  "Another signed-in user": () => environment.authenticatedContext("synthetic-other"),
};

for (const [caller, context] of Object.entries(callers)) {
  for (const [operation, request] of Object.entries(operations)) {
    test(`${caller} cannot ${operation} a student profile`, async (t) => {
      const uid = `synthetic-${randomUUID()}`;
      const path = `users/${uid}`;

      // Only setup and cleanup bypass Rules. Never clear unrelated emulator data.
      t.after(() => environment.withSecurityRulesDisabled(async (cleanup) => {
        await deleteDoc(doc(cleanup.firestore(), path));
      }));

      // A create must target a missing document or Firestore treats it as an update.
      if (operation !== "create") {
        await environment.withSecurityRulesDisabled(async (setup) => {
          await setDoc(doc(setup.firestore(), path), profile());
        });
      }

      const client = context(uid).firestore();
      await assertFails(request(doc(client, path)));
    });
  }
}

const verified = { email: "synthetic01@upsamail.edu.gh", email_verified: true };

async function seed(t, data = profile()) {
  const uid = "synthetic-" + randomUUID();
  const path = "users/" + uid;
  t.after(() => environment.withSecurityRulesDisabled(async (admin) => {
    await deleteDoc(doc(admin.firestore(), path));
  }));
  await environment.withSecurityRulesDisabled(async (admin) => {
    await setDoc(doc(admin.firestore(), path), data);
  });
  return { uid, path };
}

for (const owner of [true, false]) {
  test(owner ? "Verified owner reads own profile" : "Verified peer reads a minimal profile", async t => {
    const { uid, path } = await seed(t);
    const db = environment.authenticatedContext(owner ? uid : "synthetic-peer", {
      ...verified, email: owner ? verified.email : "peer@UPSAMAIL.EDU.GH",
    }).firestore();
    const snapshot = await assertSucceeds(getDoc(doc(db, path)));
    assert.equal(snapshot.data().indexNumber, "synthetic01");
    assert.deepEqual(Object.keys(snapshot.data()).sort(), ["createdAt", "indexNumber", "updatedAt"]);
  });

  test("Verified " + (owner ? "owner" : "peer") + " cannot write a profile", async t => {
    const { uid, path } = await seed(t);
    const db = environment.authenticatedContext(owner ? uid : "synthetic-peer", verified).firestore();
    const ref = doc(db, path);
    await assertFails(updateDoc(ref, { indexNumber: "forged" }));
    await assertFails(updateDoc(ref, { isAdmin: true }));
    await assertFails(deleteDoc(ref));
    await environment.withSecurityRulesDisabled(async (admin) => {
      await deleteDoc(doc(admin.firestore(), path));
    });
    await assertFails(setDoc(ref, profile()));
  });
}

for (const [name, claims] of [
  ["unverified", { ...verified, email_verified: false }],
  ["missing email", { email_verified: true }],
  ["missing verification claim", { email: verified.email }],
  ["wrong domain", { ...verified, email: "demo@example.invalid" }],
  ["extra suffix", { ...verified, email: "demo@upsamail.edu.gh.invalid" }],
  ["subdomain", { ...verified, email: "demo@sub.upsamail.edu.gh" }],
  ["multiple separators", { ...verified, email: "demo@other@upsamail.edu.gh" }],
  ["internal whitespace", { ...verified, email: "demo user@upsamail.edu.gh" }],
  ["admin claim alone", { admin: true }],
]) {
  test("Deny profile access with " + name, async t => {
    const { uid, path } = await seed(t);
    for (const caller of [uid, "synthetic-peer"]) {
      const db = environment.authenticatedContext(caller, claims).firestore();
      await assertFails(getDoc(doc(db, path)));
    }
  });
}

for (const [name, fields] of [
  ["private email", { email: verified.email }],
  ["verification state", { state: "approved" }],
  ["email as identity", { indexNumber: verified.email }],
  ["wrong timestamp type", { updatedAt: "today" }],
  ["empty identity", { indexNumber: "" }],
]) {
  test("Deny the whole record when it contains " + name, async t => {
    const { path } = await seed(t, { ...profile(), ...fields });
    const db = environment.authenticatedContext("synthetic-peer", verified).firestore();
    await assertFails(getDoc(doc(db, path)));
  });
}

test("Verified student cannot enumerate profiles or read unrelated paths", async t => {
  const { uid, path } = await seed(t);
  const db = environment.authenticatedContext(uid, verified).firestore();
  await assertFails(getDocs(collection(db, "users")));
  await assertFails(getDoc(doc(db, path + "/private/details")));
  await assertFails(getDoc(doc(db, "verification/" + uid)));
});
