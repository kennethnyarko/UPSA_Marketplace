const { createHash } = require("node:crypto");
const { check, ready, denyUnless, id, text, now, pick, page, approved, active } = require("../common");

function thread(db, conversationId) {
  return db.collection("conversations").doc(id(conversationId));
}

async function start(ctx, { listingId }) {
  const { uid, db } = ctx;
  const key = createHash("sha256").update(JSON.stringify([id(listingId), uid])).digest("hex");
  const ref = thread(db, key);
  await db.runTransaction(async tx => {
    await approved(tx, ctx);
    const existing = (await tx.get(ref)).data();
    if (existing) {
      denyUnless(existing.buyerUid === uid && existing.listingId === listingId);
      return;
    }
    const listing = (await tx.get(db.collection("listings").doc(listingId))).data();
    ready(listing?.status === "active");
    const sellerUid = listing.ownerUid;
    denyUnless(sellerUid !== uid);
    await active(tx, db, sellerUid);
    tx.create(ref, { listingId, buyerUid: uid, sellerUid, participantUids: [uid, sellerUid],
      createdAt: now(), updatedAt: now() });
  });
  return { conversationId: key };
}

function participants(data, uid) {
  denyUnless(data && data.participantUids.length === 2 && data.participantUids[0] === data.buyerUid &&
    data.participantUids[1] === data.sellerUid && data.participantUids.includes(uid));
}

async function send(ctx, input) {
  const { db, uid } = ctx;
  const ref = thread(db, input.conversationId);
  const body = text(input.text, 2000);
  const message = ref.collection("messages").doc();
  await db.runTransaction(async tx => {
    await approved(tx, ctx);
    const data = (await tx.get(ref)).data();
    participants(data, uid);
    await active(tx, db, uid === data.buyerUid ? data.sellerUid : data.buyerUid);
    const listing = (await tx.get(db.collection("listings").doc(data.listingId))).data();
    ready(listing && ["active","closed"].includes(listing.status));
    tx.create(message, { senderUid: uid, text: body, createdAt: now() });
    tx.update(ref, { updatedAt: now(), lastMessageAt: now() });
  });
  return { messageId: message.id };
}

async function inbox({ db, uid }, { cursor }) {
  const { docs, next } = await page(db.collection("conversations").where("participantUids","array-contains",uid),cursor,"updatedAt");
  return { items: docs.map(d => {
    participants(d.data(),uid);
    return { conversationId: d.id, ...pick(d.data(), ["listingId","participantUids","lastMessageAt","updatedAt"]) };
  }), next };
}
async function messages({ db, uid }, { conversationId, cursor }) {
  const ref = thread(db, conversationId);
  participants((await ref.get()).data(), uid);
  const { docs, next } = await page(ref.collection("messages"), cursor);
  return { items: docs.map(d => ({ messageId: d.id, ...pick(d.data(), ["text","senderUid","createdAt"]) })), next };
}
module.exports = { start, send, inbox, messages };
