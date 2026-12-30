import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { marketplace } = require("../../functions/src/marketplace");
const { local, Timestamp } = require("../../functions/src/common");
const verification = require("../../functions/src/verification");
const images = require("../../functions/src/images");

// The suite owns its isolated Firestore instance. Never clear a developer's database.
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:18080");
const ctx = local();
const { db, auth, bucket } = ctx;
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const created = [];
async function student(admin = false) {
  const uid = "synthetic-" + randomUUID();
  const email = uid + "@upsamail.edu.gh";
  await auth.createUser({ uid, email, emailVerified: true });
  created.push(uid);
  if (admin) await auth.setCustomUserClaims(uid, { admin: true });
  const time = Timestamp.now();
  await db.doc("users/" + uid).create({ indexNumber: uid, createdAt: time, updatedAt: time });
  const token = { email, email_verified: true, admin };
  const call = (action, input = {}) => marketplace.run({ auth: { uid, token }, data: { action, input } });
  return { uid, call, token };
}
after(async () => {
  for (const uid of created) {
    await auth.deleteUser(uid).catch(e => { if (e.code !== "auth/user-not-found") throw e; });
    for (const name of ["users", "verification", "accountDeletionRequests"]) await db.doc(name + "/" + uid).delete();
    for (const prefix of ["verification/", "listings/"]) await bucket.deleteFiles({ prefix: prefix + uid + "/" });
  }
  await db.terminate();
});

const denied = { code: "permission-denied" };
const invalid = { code: "invalid-argument" };
const blocked = { code: "failed-precondition" };
async function pending(s) {
  await s.call("submitId", { image: png });
  const doc = await db.doc("verification/" + s.uid).get();
  return { studentUid: s.uid, submissionId: doc.get("submissionId") };
}

test("Untrusted requests and invalid images do not count as attempts", async () => {
  const user = await student();
  await assert.rejects(marketplace.run({ data: { action: "verificationStatus", input: {} } }), { code: "unauthenticated" });
  user.token.email_verified = false;
  await assert.rejects(user.call("submitId", { image: png }), denied);
  user.token.email_verified = true;
  for (const image of ["bad", "", Buffer.alloc(5242881).toString("base64")]) {
    await assert.rejects(user.call("submitId", { image }), invalid);
  }
  await assert.rejects(user.call("submitId", { image: png, approved: true }), invalid);
  assert.deepEqual(await user.call("verificationStatus"), { state: "needs_id", attemptCount: 0 });
});

test("Concurrent ID uploads, reviewer privacy, retryable image cleanup and audit expiry", async () => {
  const user = await student(), reviewer = await student(true);
  const results = await Promise.allSettled([pending(user), pending(user)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const input = results.find(r => r.status === "fulfilled").value;
  assert.equal((await user.call("verificationStatus")).attemptCount, 1);
  const files = async () => (await bucket.getFiles({ prefix: "verification/" + user.uid + "/" }))[0];
  assert.equal((await files()).length, 1);
  await assert.rejects(user.call("reviewImage", input), denied);
  assert.equal((await reviewer.call("reviewImage", input)).image, png);
  assert.ok((await reviewer.call("reviewQueue")).items.some(i => i.studentUid === user.uid));
  const decision = { ...input, decision: "approved" };
  const remove = images.remove;
  try {
    images.remove = async () => { throw Error("simulated deletion outage"); };
    assert.equal((await reviewer.call("decideVerification", decision)).cleanupPending, true);
    await assert.rejects(verification.maintain(ctx), /Verification maintenance incomplete/);
    assert.equal((await user.call("verificationStatus")).state, "cleanup_pending");
    await assert.rejects(pending(user), blocked);
    await assert.rejects(reviewer.call("reviewImage", input), blocked);
  } finally { images.remove = remove; }
  await verification.maintain(ctx);
  await reviewer.call("decideVerification", decision);
  assert.equal((await user.call("verificationStatus")).state, "approved");
  assert.equal((await files()).length, 0);
  assert.equal((await user.call("myVerificationAudit")).items.length, 1);
  const audit = db.doc("verificationAudit/" + input.submissionId);
  await audit.update({ expiresAt: Timestamp.fromMillis(0) });
  await verification.maintain(ctx);
  assert.equal((await audit.get()).exists, false);
});

test("A bad image path cannot stop other cleanups or audit expiry", async t => {
  const broken = db.collection("verification").doc("a-" + randomUUID());
  const valid = db.collection("verification").doc("z-" + randomUUID());
  const audit = db.collection("verificationAudit").doc();
  t.after(() => Promise.all([broken.delete(), valid.delete(), audit.delete()]));
  const submissionId = randomUUID();
  const data = { state: "cleanup_pending", cleanupStatus: "pending", submissionId,
    decision: "approved", cleanupPendingSince: Timestamp.now() };
  await broken.set({ ...data, submissionId: randomUUID(), imagePath: "invalid" });
  // A missing image is safe to retry after a previous deletion.
  await valid.set({ ...data, imagePath: `verification/${valid.id}/${submissionId}/student-id` });
  await audit.set({ expiresAt: Timestamp.fromMillis(0) });
  await assert.rejects(verification.maintain(ctx), /Verification maintenance incomplete: 1 failed/);
  assert.equal((await broken.get()).get("state"), "cleanup_pending");
  assert.equal((await valid.get()).get("state"), "approved");
  assert.equal((await audit.get()).exists, false);
});

test("Three finalized rejections lock the student without duplicate counts", async () => {
  const user = await student(), reviewer = await student(true);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const input = await pending(user);
    const decision = { ...input, decision: "rejected", rejectionReasonCode: "details_mismatch" };
    await Promise.all([reviewer.call("decideVerification", decision), reviewer.call("decideVerification", decision)]);
    const status = await user.call("verificationStatus");
    assert.equal(status.state, attempt === 3 ? "locked" : "rejected_resubmit");
    assert.equal(status.attemptCount, attempt);
    assert.equal(status.imagePath, undefined);
  }
  await assert.rejects(pending(user), blocked);
  assert.equal((await user.call("myVerificationAudit")).items.length, 3);
});

async function approvedStudent() {
  const user = await student();
  await db.doc("verification/" + user.uid).set({ state: "approved", decision: "approved",
    cleanupStatus: "complete", attemptCount: 1, updatedAt: Timestamp.now() });
  return user;
}
const sample = { title: "Synthetic sample", description: "Demo only", categoryId: "academic", type: "free" };
async function publish(owner) {
  const listing = await owner.call("createDraft", sample);
  await owner.call("addListingImage", { ...listing, image: png });
  await owner.call("publishListing", listing);
  return listing;
}

test("Listing ownership, price, image boundaries, closure and moderation", async () => {
  const owner = await approvedStudent(), peer = await approvedStudent(), reader = await student();
  await assert.rejects(reader.call("createDraft", sample), denied);
  await assert.rejects(owner.call("createDraft", { ...sample, pricePesewas: 1 }), invalid);
  await assert.rejects(owner.call("createDraft", { ...sample, categoryId: "invented" }), invalid);
  await assert.rejects(owner.call("createDraft", { ...sample, type: "sell", pricePesewas: 1.1 }), invalid);
  const listing = await owner.call("createDraft", { ...sample, type: "sell" });
  await assert.rejects(owner.call("publishListing", listing), blocked);
  await assert.rejects(peer.call("addListingImage", { ...listing, image: png }), denied);
  const photo = await owner.call("addListingImage", { ...listing, image: png });
  await assert.rejects(peer.call("listingImage", { ...listing, ...photo }), denied);
  await assert.rejects(owner.call("publishListing", listing), invalid);
  await owner.call("editListing", { ...listing, ...sample, type: "sell", pricePesewas: 1250 });
  for (let i = 1; i < 5; i++) await owner.call("addListingImage", { ...listing, image: png });
  await assert.rejects(owner.call("addListingImage", { ...listing, image: png }), blocked);
  await owner.call("publishListing", listing);
  assert.equal((await reader.call("listingImage", { ...listing, ...photo })).image, png);
  await assert.rejects(reader.call("listingImage", { ...listing, imageId: "fake" }), denied);
  await assert.rejects(peer.call("closeListing", listing), denied);
  await owner.call("closeListing", listing);
  assert.equal((await owner.call("listing", listing)).closedReason, "sold");
  await assert.rejects(reader.call("listing", listing), denied);
  const admin = await student(true);
  await admin.call("removeListing", { ...listing, removalReasonCode: "spam" });
  await assert.rejects(owner.call("publishListing", listing), blocked);
});

test("Stable 20-item category pages exclude drafts and private fields", async () => {
  const owner = await approvedStudent();
  const docs = Array.from({ length: 22 }, () => db.collection("listings").doc());
  const stamp = Timestamp.now();
  const batch = db.batch();
  docs.forEach((ref,i) => batch.create(ref, { ...sample, type: "wanted", ownerUid: owner.uid,
    ownerIndexNumber: owner.uid, status: i === 21 ? "draft" : "active",
    imageIds: ["synthetic"], createdAt: stamp, updatedAt: stamp }));
  await batch.commit();
  const input = { categoryId: "academic" };
  const first = await owner.call("browse", input);
  const second = await owner.call("browse", { ...input, cursor: first.next });
  assert.equal(first.items.length, 20);
  assert.equal(second.items.length, 1);
  assert.equal(new Set([...first.items,...second.items].map(d => d.listingId)).size, 21);
  assert.equal(second.next, null);
  await Promise.all(docs.map(d => d.delete()));
});

test("One thread per buyer, immutable sender, private messages and closure", async () => {
  const owner = await approvedStudent(), buyer = await approvedStudent(), outsider = await approvedStudent();
  const admin = await student(true);
  const listing = await publish(owner);
  const [thread, retry] = await Promise.all([buyer.call("startConversation", listing), buyer.call("startConversation", listing)]);
  assert.deepEqual(thread, retry);
  const send = { ...thread, text: "Synthetic text" };
  await assert.rejects(outsider.call("sendMessage", send), denied);
  await assert.rejects(buyer.call("sendMessage", { ...send, senderUid: owner.uid }), invalid);
  await assert.rejects(admin.call("messages", thread), denied);
  for (const body of [" ", "x".repeat(2001)]) await assert.rejects(buyer.call("sendMessage", { ...thread, text: body }), invalid);
  await buyer.call("sendMessage", { ...thread, text: "a".repeat(2000) });
  assert.equal((await owner.call("messages", thread)).items[0].senderUid, buyer.uid);
  await owner.call("closeListing", listing);
  await assert.rejects(outsider.call("startConversation", listing), blocked);
  await owner.call("sendMessage", send);
  assert.equal((await buyer.call("messages", thread)).items.length, 2);
  assert.equal((await buyer.call("inbox")).items.length, 1);
});

test("Duplicate reports, restricted decisions, private notes and new concerns", async () => {
  const reporter = await approvedStudent(), target = await approvedStudent(), admin = await student(true);
  const report = { targetType: "account", targetId: target.uid, reasonCode: "spam" };
  const submit = () => reporter.call("submitReport", report);
  const results = await Promise.allSettled([submit(),submit()]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  await assert.rejects(submit(), { code: "already-exists" });
  const item = (await reporter.call("myReports")).items[0];
  const decision = { reportId: item.reportId, status: "dismissed", resolutionNote: "Synthetic note" };
  await assert.rejects(target.call("decideReport", decision), denied);
  await assert.rejects(target.call("reportQueue"), denied);
  assert.equal((await target.call("myReports")).items.length, 0);
  await admin.call("decideReport", decision);
  await admin.call("decideReport", decision);
  assert.equal((await reporter.call("myReports")).items[0].resolutionNote, undefined);
  await submit();
  assert.equal((await reporter.call("myReports")).items.length, 2);
  await assert.rejects(reporter.call("submitReport", { ...report, targetType: "message" }), invalid);
});

test("Deletion is owner-requested, administrator-run, resumable and repeatable", async () => {
  const user = await approvedStudent(), peer = await approvedStudent(), admin = await student(true);
  const studentUid = user.uid;
  const listing = await publish(user);
  const thread = await peer.call("startConversation", listing);
  await peer.call("sendMessage", { ...thread, text: "Synthetic" });
  const report = await peer.call("submitReport", { targetType: "listing", targetId: listing.listingId, reasonCode: "spam" });
  await assert.rejects(peer.call("requestDeletion", { studentUid }), invalid);
  await assert.rejects(peer.call("processDeletion", { studentUid }), denied);
  const request = await user.call("requestDeletion");
  assert.deepEqual(await user.call("requestDeletion"), request);
  assert.equal((await user.call("deletionStatus")).status, "requested");
  assert.ok((await admin.call("deletionQueue")).items.some(d => d.studentUid === studentUid));
  const run = () => admin.call("processDeletion", { studentUid });
  const paused = await run();
  assert.equal(paused.status, "retry_pending");
  assert.equal(paused.currentStep, "delete_listing_images");
  assert.equal((await auth.getUser(studentUid)).disabled, true);
  assert.equal((await db.doc("listings/" + listing.listingId).get()).get("status"), "removed");
  await admin.call("decideReport", { ...report, status: "resolved" });
  const done = await run();
  assert.equal(done.status, "completed");
  assert.deepEqual(await run(), done);
  await assert.rejects(auth.getUser(studentUid), { code: "auth/user-not-found" });
  for (const path of ["users/" + studentUid,"verification/" + studentUid,"listings/" + listing.listingId,
    "conversations/" + thread.conversationId]) assert.equal((await db.doc(path).get()).exists,false);
  assert.equal((await db.collection("conversations/" + thread.conversationId + "/messages").get()).empty,true);
  assert.equal((await bucket.getFiles({ prefix: "listings/" + studentUid + "/" }))[0].length,0);
});
