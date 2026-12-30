import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getFirebaseClients } from "../../dist/config/index.js";

const { emulators } = JSON.parse(await readFile(new URL("../../firebase.json", import.meta.url)));
const localOrigin = "http://127.0.0.1:" + emulators.hosting.port;

test("Reject missing or unsupported modes before loading the SDK", (t) => {
  globalThis.location = new URL(localOrigin);
  t.after(() => { delete globalThis.location; });
  for (const mode of [undefined, "", "staging", "production", "LOCAL"]) {
    assert.throws(() => getFirebaseClients(mode), /explicit local mode/);
  }
});

test("Reject missing, remote and wrong-port origins even with local selected", (t) => {
  t.after(() => { delete globalThis.location; });
  assert.throws(() => getFirebaseClients("local"), /explicit local mode/);
  for (const origin of ["https://example.invalid", "http://localhost:4000", "http://localhost.example.invalid:5005"]) {
    globalThis.location = new URL(origin);
    assert.throws(() => getFirebaseClients("local"), /explicit local mode/);
  }
});

test("Built browser SDK shares one demo app and uses only configured emulator endpoints", async (t) => {
  globalThis.location = new URL(localOrigin);
  t.after(() => { delete globalThis.location; });
  const pending = getFirebaseClients("local");
  assert.equal(getFirebaseClients("local"), pending);
  const clients = await pending;
  const { auth, firestore, storage, functions } = clients;
  const { deleteApp } = await import("../../dist/vendor/firebase-app.js");
  t.after(() => deleteApp(auth.app));
  for (const client of Object.values(clients)) assert.equal(client.app, auth.app);
  assert.equal(auth.app.options.projectId, "demo-upsa-marketplace");
  assert.equal(auth.app.options.storageBucket, "demo-upsa-marketplace.appspot.com");
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, emulators.auth.port);
  // SDK-specific inspection confined to tests. No live requests or credentials.
  const settings = firestore._getSettings();
  assert.equal(settings.host, "127.0.0.1:" + emulators.firestore.port);
  assert.equal(settings.ssl, false);
  assert.equal(storage.host, "127.0.0.1:" + emulators.storage.port);
  assert.equal(functions.emulatorOrigin, "http://127.0.0.1:" + emulators.functions.port);
  globalThis.location = new URL("http://localhost:" + emulators.hosting.port);
  assert.equal(await getFirebaseClients("local"), clients);
  assert.throws(() => getFirebaseClients("production"), /explicit local mode/);
});
