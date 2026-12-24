import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getFirebaseClients } from "../../dist/config/index.js";
import { getMarketplaceAccess, logoutStudent } from "../../dist/services/auth/index.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";
import {
  applyActionCode, createUserWithEmailAndPassword, deleteUser, sendEmailVerification,
} from "../../dist/vendor/firebase-auth.js";

const local = { environment: "local" };

test("Missing origin cannot produce browsing eligibility", async () => {
  assert.deepEqual(await getMarketplaceAccess(local), { state: "unavailable" });
});

test("Only verified UPSA accounts are eligible for read-only browsing", async (t) => {
  globalThis.location = new URL("http://127.0.0.1:5005");
  const { auth } = await getFirebaseClients("local");
  t.after(async () => {
    delete globalThis.location;
    await deleteApp(auth.app);
  });
  assert.equal(auth.emulatorConfig.host, "127.0.0.1");
  assert.equal(auth.emulatorConfig.port, 9099);
  assert.deepEqual(await getMarketplaceAccess(local), { state: "signed-out" });

  for (const domain of ["example.invalid", "upsamail.edu.gh"]) {
    await t.test(domain, async () => {
      const email = `synthetic-${randomUUID()}@${domain}`;
      // Bypass our registration form to exercise a non-UPSA Firebase identity too.
      const { user } = await createUserWithEmailAndPassword(auth, email, randomUUID());
      const upsa = domain === "upsamail.edu.gh";
      try {
        assert.deepEqual(await getMarketplaceAccess({ ...local, emailVerified: true, approved: true }),
          { state: upsa ? "email-unverified" : "ineligible-email" });

        await sendEmailVerification(user);
        const inbox = await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-upsa-marketplace/oobCodes");
        assert.ok(inbox.ok);
        const { oobCodes } = await inbox.json();
        const link = oobCodes.find(item => item.email === email && item.requestType === "VERIFY_EMAIL");
        assert.ok(link?.oobCode);
        await applyActionCode(auth, link.oobCode);
        assert.deepEqual(await getMarketplaceAccess(local),
          { state: upsa ? "read-only-eligible" : "ineligible-email" });
        assert.equal(user.emailVerified, true);
        assert.deepEqual(await getMarketplaceAccess({}), { state: "unavailable" });
        assert.equal((await logoutStudent(local)).ok, true);
        assert.deepEqual(await getMarketplaceAccess(local), { state: "signed-out" });
      } finally {
        await deleteUser(user);
      }
    });
  }
});
