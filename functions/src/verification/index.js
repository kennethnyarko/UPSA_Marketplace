const { randomUUID } = require("node:crypto");
const { active, check, denyUnless, ready, id, text, pick, page, now, Timestamp, FieldValue } = require("../common");
const images = require("../images");

const reasons = ["blurry_unreadable", "incomplete_or_wrong_side", "details_mismatch", "altered_or_invalid", "other"];
const record = (db, uid) => db.collection("verification").doc(id(uid));
const imagePath = (uid, submission) => "verification/" + id(uid) + "/" + id(submission) + "/student-id";

async function status({ db, uid }) {
  const data = (await record(db, uid).get()).data();
  if (!data) return { state: "needs_id", attemptCount: 0 };
  return pick(data, ["state", "attemptCount", "submittedAt", "reviewedAt", "rejectionReasonCode", "rejectionExplanation"]);
}

async function submit(ctx, { image }) {
  const { db, uid, bucket, indexNumber } = ctx;
  const ref = record(db, uid);
  const submissionId = randomUUID();
  const file = bucket.file(imagePath(uid, submissionId));
  function available(data) {
    ready(!data || (["needs_id","rejected_resubmit"].includes(data.state) &&
      data.attemptCount < 3 && data.cleanupStatus !== "pending"));
  }
  available((await ref.get()).data());
  await images.save(file, image);
  try {
    await db.runTransaction(async tx => {
      await active(tx, db, uid);
      const profile = await tx.get(db.collection("users").doc(uid));
      denyUnless(profile.get("indexNumber") === indexNumber);
      const previous = (await tx.get(ref)).data();
      available(previous);
      tx.set(ref, { state: "pending_review", attemptCount: (previous?.attemptCount ?? 0) + 1,
        imagePath: file.name, submissionId, submittedAt: now(), updatedAt: now() });
    });
  } catch (error) {
    // A concurrent submission may have won. Never delete another request's file.
    if ((await ref.get()).get("submissionId") !== submissionId) await images.remove(file);
    throw error;
  }
  return { state: "pending_review" };
}

async function queue({ db, uid }, { cursor }) {
  const { docs, next } = await page(db.collection("verification").where("state","==","pending_review"),
    cursor, "submittedAt");
  return { items: docs.filter(d => d.id !== uid).map(d => ({ studentUid: d.id,
    ...pick(d.data(), ["submissionId","attemptCount","submittedAt"]) })), next };
}
async function reviewImage({ db, bucket, uid }, { studentUid, submissionId }) {
  denyUnless(uid !== studentUid);
  const ref = record(db, studentUid);
  const current = await ref.get();
  const path = imagePath(studentUid, submissionId);
  ready(current.get("state") === "pending_review" && current.get("imagePath") === path);
  const profile = await db.collection("users").doc(studentUid).get();
  ready(profile.exists);
  const result = await images.read(bucket.file(path));
  ready((await ref.get()).updateTime?.isEqual(current.updateTime));
  return { ...result, indexNumber: profile.get("indexNumber") };
}

// The decision and audit commit together. Approval waits for confirmed removal.
async function cleanup({ db, bucket }, studentUid, submissionId) {
  const ref = record(db, studentUid);
  const current = (await ref.get()).data();
  if (current?.state !== "cleanup_pending" || current.submissionId !== submissionId) return;
  const path = imagePath(studentUid, submissionId);
  ready(current.imagePath === path);
  try {
    await images.remove(bucket.file(path));
  } catch {
    console.error("ID cleanup pending", { submissionId });
    return false;
  }
  await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (data?.state !== "cleanup_pending" || data.submissionId !== submissionId) return;
    const state = data.decision === "approved" ? "approved" :
      data.attemptCount >= 3 ? "locked" : "rejected_resubmit";
    tx.update(ref, { state, cleanupStatus: "complete", imagePath: FieldValue.delete(),
      submissionId: FieldValue.delete(), cleanupPendingSince: FieldValue.delete(), updatedAt: now() });
  });
}

function expiry(time) {
  const date = time.toDate();
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return Timestamp.fromDate(date);
}

async function decide(ctx, input) {
  const { db, uid } = ctx;
  const { studentUid, submissionId, decision, rejectionReasonCode, rejectionExplanation } = input;
  denyUnless(uid !== studentUid);
  check(["approved","rejected"].includes(decision));
  const extra = {};
  if (decision === "rejected") {
    check(reasons.includes(rejectionReasonCode));
    extra.rejectionReasonCode = rejectionReasonCode;
    if (rejectionReasonCode === "other") extra.rejectionExplanation = text(rejectionExplanation);
  } else check(rejectionReasonCode === undefined);
  if (rejectionReasonCode !== "other") check(rejectionExplanation === undefined);
  const ref = record(db, studentUid);
  const audit = db.collection("verificationAudit").doc(id(submissionId));
  await db.runTransaction(async tx => {
    const existing = (await tx.get(audit)).data();
    if (existing) {
      ready(existing.studentUid === studentUid && existing.administratorUid === uid && existing.decision === decision);
      return;
    }
    await active(tx, db, studentUid);
    const current = (await tx.get(ref)).data();
    ready(current?.state === "pending_review" && current.submissionId === submissionId);
    const decisionAt = Timestamp.now();
    tx.create(audit, { studentUid, administratorUid: uid, decision, decisionAt, expiresAt: expiry(decisionAt) });
    tx.update(ref, { state: "cleanup_pending", decision, ...extra, reviewerUid: uid,
      reviewedAt: decisionAt, cleanupStatus: "pending", cleanupPendingSince: now(), updatedAt: now() });
  });
  await cleanup(ctx, studentUid, submissionId);
  const data = (await ref.get()).data();
  return { decision, cleanupPending: data?.submissionId === submissionId && data.state === "cleanup_pending" };
}

async function audits({ db, uid }, { cursor }) {
  const { docs, next } = await page(db.collection("verificationAudit").where("studentUid","==",uid), cursor,"decisionAt");
  return { items: docs.filter(d => d.get("expiresAt").toMillis() > Date.now())
    .map(d => pick(d.data(), ["decision","decisionAt","expiresAt"])), next };
}

async function maintain(ctx, logger = require("firebase-functions/logger")) {
  // Finish independent work before reporting a failed scheduled run.
  let failures = 0;
  async function processQueue(name, query, handle) {
    let snapshot;
    try {
      snapshot = await query.get();
    } catch {
      console.error("Verification queue unavailable", { queue: name });
      failures++;
      return;
    }
    for (const doc of snapshot.docs) {
      try {
        if (await handle(doc) === false) failures++;
      } catch {
        console.error("Verification maintenance item failed", { queue: name });
        failures++;
      }
    }
  }
  await processQueue("images", ctx.db.collection("verification").where("state","==","cleanup_pending"),
    doc => cleanup(ctx, doc.id, doc.get("submissionId")));
  await processQueue("audits", ctx.db.collection("verificationAudit").where("expiresAt","<=",Timestamp.now()),
    doc => doc.ref.delete({ lastUpdateTime: doc.updateTime }));
  if (failures) {
    logger.error("Verification maintenance incomplete", {
      event: "verification_maintenance_failed", failures,
    });
    throw new Error(`Verification maintenance incomplete: ${failures} failed operations`);
  }
}
module.exports = { status, submit, queue, reviewImage, decide, audits, maintain, expiry };
