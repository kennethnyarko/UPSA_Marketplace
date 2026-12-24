import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

let environment;

before(async () => {
  const rules = await readFile(
    new URL("../../firebase/firestore.rules", import.meta.url),
    "utf8"
  );
  environment = await initializeTestEnvironment({
    projectId: "demo-upsa-marketplace",
    firestore: { host: "127.0.0.1", port: 8080, rules },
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
