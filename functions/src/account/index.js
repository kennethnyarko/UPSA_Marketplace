const { id, ready, denyUnless, now, pick, page, FieldValue } = require("../common");
const steps = ["disable_auth","remove_active_listings","delete_id_image","delete_listing_images",
  "remove_profile","remove_messages","finalize"];
const requestRef = (db, uid) => db.collection("accountDeletionRequests").doc(id(uid));
const publicFields = ["status","requestedAt","updatedAt","completedAt"];

async function requestDeletion({ db, uid }) {
  const ref = requestRef(db, uid);
  return db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    if (current) return { status: current.status };
    tx.create(ref, { status: "requested", currentStep: steps[0], requestedAt: now(), updatedAt: now(), retryCount: 0 });
    return { status: "requested" };
  });
}

async function status({ db, uid }) {
  const current = (await requestRef(db, uid).get()).data();
  return current ? pick(current, publicFields) : { status: "none" };
}

async function queue({ db }, { cursor }) {
  const { docs, next } = await page(db.collection("accountDeletionRequests")
    .where("status","in",["requested","processing","retry_pending"]), cursor, "requestedAt");
  return { items: docs.map(d => ({ studentUid: d.id,
    ...pick(d.data(), [...publicFields,"currentStep","retryCount","lastErrorCode"]) })), next };
}

async function unlessMissing(operation) {
  try { await operation(); } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }
}

async function runStep({ db, bucket, auth, uid }, student, step) {
  const owned = db.collection("listings").where("ownerUid","==",student);
  switch (step) {
    case "disable_auth":
      await unlessMissing(() => auth.updateUser(student, { disabled: true }));
      break;
    case "remove_active_listings":
      for (const doc of (await owned.get()).docs) {
        if (doc.get("status") === "active") {
          await doc.ref.update({ status: "removed", removedAt: now(), updatedAt: now(),
            removedByUid: uid, removalReasonCode: "other" });
        }
      }
      break;
    case "delete_id_image":
      await bucket.deleteFiles({ prefix: "verification/" + student + "/" });
      await db.collection("verification").doc(student).delete();
      break;
    case "delete_listing_images":
      // Pause for case review before destroying any listing evidence.
      for (const doc of (await owned.get()).docs) {
        const open = await db.collection("reports").where("targetType","==","listing")
          .where("targetId","==",doc.id).where("status","==","open").limit(1).get();
        ready(open.empty);
      }
      await bucket.deleteFiles({ prefix: "listings/" + student + "/" });
      for (const doc of (await owned.get()).docs) await doc.ref.delete();
      break;
    case "remove_profile": {
      const cases = await db.collection("reports").where("targetType","==","account")
        .where("targetId","==",student).where("status","==","open").limit(1).get();
      ready(cases.empty);
      await db.collection("users").doc(student).delete();
      break;
    }
    case "remove_messages": {
      const threads = await db.collection("conversations").where("participantUids","array-contains",student).get();
      for (const thread of threads.docs) await db.recursiveDelete(thread.ref);
      break;
    }
    case "finalize":
      await unlessMissing(() => auth.deleteUser(student));
      break;
    default: ready(false);
  }
}

// Each step is repeatable. A retried worker can advance only the step it read.
async function processDeletion(ctx, { studentUid }) {
  const { uid, db } = ctx;
  denyUnless(uid !== studentUid);
  const ref = requestRef(db, studentUid);
  for (const step of steps) {
    const run = await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      ready(current && steps.includes(current.currentStep));
      if (current.status === "completed" || current.currentStep !== step) return false;
      tx.update(ref, { status: "processing", processedByUid: uid, updatedAt: now() });
      return true;
    });
    if (!run) continue;
    let failed = false;
    try {
      await runStep(ctx, studentUid, step);
    } catch {
      failed = true;
      console.error("Deletion requires retry", { step });
    }
    await db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data();
      if (current.currentStep !== step || current.status === "completed") return;
      if (failed) {
        tx.update(ref, { status: "retry_pending", lastErrorCode: "step_incomplete",
          updatedAt: now(), retryCount: FieldValue.increment(1) });
        return;
      }
      const next = steps[steps.indexOf(step) + 1];
      tx.update(ref, { updatedAt: now(), lastErrorCode: FieldValue.delete(),
        ...(next ? { currentStep: next } : { status: "completed", completedAt: now() }) });
    });
    if (failed) break;
  }
  return pick((await ref.get()).data(), ["status","currentStep","retryCount"]);
}

module.exports = { requestDeletion, status, queue, processDeletion };
