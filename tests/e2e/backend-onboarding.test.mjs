// Run against a combined local build containing the auth and profile branches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { getFirebaseClients } from "../../dist/config/index.js";
import { registerStudent, requestStudentEmailVerification, logoutStudent, loginStudent }
  from "../../dist/services/auth/index.js";
import { callMarketplace, ensureMyStudentProfile } from "../../dist/services/functions/marketplace.js";
import { applyActionCode } from "../../dist/vendor/firebase-auth.js";
import { deleteApp } from "../../dist/vendor/firebase-app.js";

const require = createRequire(import.meta.url);
const { local } = require("../../functions/src/common");
const env = { environment: "local" };
const image = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("SDK to callable: verify, create profile, review ID, publish and browse", async t => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:18080");
  const { auth: accounts, db, bucket } = local();
  globalThis.location = new URL("http://127.0.0.1:5005");
  const { auth } = await getFirebaseClients("local");
  const credentials = { ...env, email: "synthetic-" + randomUUID() + "@upsamail.edu.gh", password: randomUUID() };
  const reviewer = { ...env, email: "synthetic-" + randomUUID() + "@upsamail.edu.gh", password: randomUUID() };
  const call = (action, input = {}) => callMarketplace({ ...env, action, input });
  const run = async (action, input) => {
    const result = await call(action, input);
    assert.equal(result.ok, true, action + " failed: " + result.code);
    return result.data;
  };
  let studentUid, reviewerUid;
  t.after(async () => {
    await deleteApp(auth.app);
    delete globalThis.location;
    if (reviewerUid) await accounts.deleteUser(reviewerUid);
    if (studentUid) {
      await accounts.deleteUser(studentUid);
      for (const name of ["users","verification"]) await db.doc(name + "/" + studentUid).delete();
      for (const [name,key] of [["verificationAudit","studentUid"],["listings","ownerUid"]]) {
        const docs = await db.collection(name).where(key,"==",studentUid).get();
        for (const doc of docs.docs) await doc.ref.delete();
      }
      for (const name of ["verification","listings"]) await bucket.deleteFiles({prefix: name + "/" + studentUid + "/"});
    }
    await db.terminate();
  });
  assert.equal((await registerStudent(credentials)).ok,true);
  studentUid = auth.currentUser.uid;
  assert.equal((await ensureMyStudentProfile(env)).ok,false);
  assert.equal((await requestStudentEmailVerification(env)).linkRequested,true);
  const response = await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-upsa-marketplace/oobCodes");
  const { oobCodes } = await response.json();
  await applyActionCode(auth, oobCodes.find(d => d.email === credentials.email).oobCode);
  assert.deepEqual(await ensureMyStudentProfile(env), {ok:true, data:{created:true}});
  assert.deepEqual(await ensureMyStudentProfile(env), {ok:true, data:{created:false}});
  const content = { title:"Synthetic demo",description:"Sample only",type:"wanted",categoryId:"other" };
  assert.equal((await call("createDraft",content)).code,"permission-denied");
  await run("submitId",{ image });
  assert.equal((await call("reviewQueue")).code,"permission-denied");
  await logoutStudent(env);
  reviewerUid = (await accounts.createUser({ email: reviewer.email, password: reviewer.password })).uid;
  await accounts.setCustomUserClaims(reviewerUid,{admin:true});
  assert.equal((await loginStudent(reviewer)).ok, true);
  const pending = (await run("reviewQueue")).items.find(d => d.studentUid === studentUid);
  const target = { studentUid, submissionId: pending.submissionId };
  assert.equal((await run("reviewImage",target)).image, image);
  assert.equal((await run("decideVerification",{...target,decision:"approved"})).cleanupPending,false);
  await logoutStudent(env);
  assert.equal((await loginStudent(credentials)).ok,true);
  const listing = await run("createDraft", content);
  await run("addListingImage",{...listing,image});
  await run("publishListing",listing);
  const feed = await run("browse",{categoryId:"other"});
  assert.ok(feed.items.some(d => d.listingId === listing.listingId));
  await logoutStudent(env);
  assert.equal((await call("browse")).code,"unauthenticated");
});
