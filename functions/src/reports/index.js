const { check, ready, denyUnless, id, text, now, pick, page, approved, active } = require("../common");
const { reasons } = require("../listings");

async function submit(ctx, { targetType, targetId, reasonCode, explanation }) {
  const { db, uid } = ctx;
  check(["listing","account"].includes(targetType) && reasons.includes(reasonCode));
  const target = db.collection(targetType === "listing" ? "listings" : "users").doc(id(targetId));
  const report = db.collection("reports").doc();
  const key = { reporterUid: uid, targetType, targetId, reasonCode, status: "open" };
  const extra = explanation === undefined ? {} : { explanation: text(explanation) };
  await db.runTransaction(async tx => {
    await approved(tx, ctx);
    const subject = (await tx.get(target)).data();
    ready(subject && (targetType !== "listing" || subject.status !== "removed"));
    await active(tx, db, targetType === "listing" ? subject.ownerUid : targetId);
    let duplicates = db.collection("reports");
    for (const [field, value] of Object.entries(key)) duplicates = duplicates.where(field, "==", value);
    check((await tx.get(duplicates.limit(1))).empty, "already-exists");
    // Serialize concurrent creates for one reporter, including when the query is empty.
    tx.update(db.collection("users").doc(uid), { updatedAt: now() });
    tx.create(report, { ...key, ...extra, createdAt: now(), updatedAt: now() });
  });
  return { reportId: report.id };
}
async function mine({ db, uid }, { cursor }) {
  const { docs, next } = await page(db.collection("reports").where("reporterUid","==",uid), cursor);
  return { items: docs.map(d => ({ reportId: d.id, ...pick(d.data(),
    ["targetType","targetId","reasonCode","status","createdAt","resolvedAt"]) })), next };
}
async function queue({ db }, { cursor }) {
  const { docs, next } = await page(db.collection("reports").where("status","==","open"), cursor);
  return { items: docs.map(d => ({ reportId: d.id, ...pick(d.data(),
    ["targetType","targetId","reporterUid","reasonCode","explanation","createdAt"]) })), next };
}
async function decide({ db, uid }, { reportId, status, resolutionNote }) {
  check(["resolved","dismissed"].includes(status));
  const ref = db.collection("reports").doc(id(reportId));
  return db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    ready(data);
    if (data.status === status && data.resolvedByUid === uid) return { status };
    ready(data.status === "open");
    tx.update(ref, { status, resolvedByUid: uid, resolvedAt: now(), updatedAt: now(),
      ...(resolutionNote === undefined ? {} : { resolutionNote: text(resolutionNote) }) });
    return { status };
  });
}
module.exports = { submit, mine, queue, decide };
