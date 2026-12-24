import { after, before, test } from "node:test";
import { rejects } from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";

let environment;
const projectId = "demo-upsa-marketplace";
const bucket = `gs://${projectId}.appspot.com`;

before(async () => {
  const rules = await readFile(new URL("../../firebase/storage.rules", import.meta.url), "utf8");
  environment = await initializeTestEnvironment({
    projectId,
    storage: { host: "127.0.0.1", port: 9199, rules },
  });
});

after(() => environment?.cleanup());

// A synthetic one-pixel PNG stands in for both image types.
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);
const upload = (file) => uploadBytes(file, pixel, { contentType: "image/png" });

const paths = {
  "private ID image": (uid) => `verification/${uid}/synthetic-submission/student-id`,
  "listing image": (uid) => `listings/${uid}/synthetic-listing/synthetic-image`,
};
const callers = {
  "Signed-out visitor": () => environment.unauthenticatedContext(),
  "Signed-in owner": (uid) => environment.authenticatedContext(uid),
  "Another signed-in user": () => environment.authenticatedContext("synthetic-other"),
};
const operations = { upload, download: getBytes, overwrite: upload, delete: deleteObject };

for (const [image, buildPath] of Object.entries(paths)) {
  for (const [caller, context] of Object.entries(callers)) {
    for (const [action, request] of Object.entries(operations)) {
      test(`${caller} cannot ${action} a ${image}`, async (t) => {
        const uid = `synthetic-${randomUUID()}`;
        const path = buildPath(uid);
        const file = (client) => ref(client.storage(bucket), path);

        // Only touch this test's object, even when an unexpected upload succeeds.
        t.after(() => environment.withSecurityRulesDisabled(async (cleanup) => {
          try {
            await deleteObject(file(cleanup));
          } catch (error) {
            if (error.code !== "storage/object-not-found") throw error;
          }
        }));

        if (action !== "upload") {
          await environment.withSecurityRulesDisabled(async (setup) => {
            await upload(file(setup));
          });
        }

        // A missing file or a connection failure must never count as a denial.
        await rejects(request(file(context(uid))), { code: "storage/unauthorized" });
      });
    }
  }
}
