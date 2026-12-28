const { check, ready, denyUnless, id, text, now, pick, page, approved, FieldValue } = require("../common");
const { randomUUID } = require("node:crypto");
const images = require("../images");

const categories = ["fashion_beauty","electronics","food_drinks","academic","hostels_accommodation","services","other"];
const closing = { sell: "sold", wanted: "found", free: "given_away" };
const reasons = ["suspected_scam_or_fraud","prohibited_item_or_service","misleading_or_inaccurate",
  "duplicate_listing","harassment_or_inappropriate_content","spam","other"];
const path = (owner, listing, image) => "listings/" + id(owner) + "/" + id(listing) + "/" + id(image);
const ref = (db, listingId) => db.collection("listings").doc(id(listingId));
const publicFields = ["ownerUid","ownerIndexNumber","title","description","type","categoryId",
  "pricePesewas","status","imageIds","createdAt","updatedAt","closedReason","closedAt"];

function content({ type, title, description, categoryId, pricePesewas }, publishing) {
  check(typeof type === "string" && Object.hasOwn(closing, type) && categories.includes(categoryId));
  const data = { type, categoryId, title: text(title), description: text(description) };
  if (type === "sell" && (publishing || pricePesewas !== undefined)) {
    check(Number.isSafeInteger(pricePesewas) && pricePesewas >= 0);
    data.pricePesewas = pricePesewas;
  } else check(pricePesewas === undefined);
  return data;
}
async function draft(ctx, input) {
  const listing = ctx.db.collection("listings").doc();
  const data = content(input, false);
  await ctx.db.runTransaction(async tx => {
    await approved(tx, ctx);
    tx.create(listing, { ...data, ownerUid: ctx.uid, ownerIndexNumber: ctx.indexNumber,
      status: "draft", imageIds: [], createdAt: now(), updatedAt: now() });
  });
  return { listingId: listing.id };
}
function editOwned(ctx, listingId, change) {
  const listing = ref(ctx.db, listingId);
  return ctx.db.runTransaction(async tx => {
    await approved(tx, ctx);
    const data = (await tx.get(listing)).data();
    denyUnless(data?.ownerUid === ctx.uid);
    ready(["draft","active"].includes(data.status));
    const patch = await change(data);
    tx.update(listing, { ...patch, updatedAt: now() });
    return { status: patch.status ?? data.status };
  });
}
function edit(ctx, input) {
  return editOwned(ctx, input.listingId, data => {
    if (data.status === "active") ready(input.type === data.type);
    return { pricePesewas: FieldValue.delete(), ...content(input, data.status === "active") };
  });
}
async function addImage(ctx, { listingId, image }) {
  const imageId = randomUUID();
  const listing = ref(ctx.db, listingId);
  const file = ctx.bucket.file(path(ctx.uid, listingId, imageId));
  await ctx.db.runTransaction(async tx => {
    await approved(tx, ctx);
    const data = (await tx.get(listing)).data();
    denyUnless(data?.ownerUid === ctx.uid);
    ready(["draft","active"].includes(data.status) && data.imageIds.length < 5);
  });
  await images.save(file, image);
  try {
    await editOwned(ctx, listingId, data => {
      ready(data.imageIds.length < 5);
      return { imageIds: [...data.imageIds, imageId] };
    });
  } catch (error) {
    if (!(await listing.get()).get("imageIds")?.includes(imageId)) await images.remove(file);
    throw error;
  }
  return { imageId };
}
function publish(ctx, { listingId }) {
  return editOwned(ctx, listingId, async data => {
    ready(data.status === "draft" && data.imageIds.length >= 1 && data.imageIds.length <= 5);
    content(data, true);
    for (const imageId of data.imageIds) {
      const file = ctx.bucket.file(path(ctx.uid, listingId, imageId));
      ready((await file.exists())[0]);
    }
    return { status: "active" };
  });
}
function close(ctx, { listingId }) {
  return editOwned(ctx, listingId, data => {
    ready(data.status === "active");
    return { status: "closed", closedReason: closing[data.type], closedAt: now() };
  });
}
async function remove(ctx, { listingId, removalReasonCode, removalNote }) {
  check(reasons.includes(removalReasonCode));
  const listing = ref(ctx.db, listingId);
  return ctx.db.runTransaction(async tx => {
    const data = (await tx.get(listing)).data();
    ready(data && ["active","closed"].includes(data.status));
    tx.update(listing, { status: "removed", removedAt: now(), updatedAt: now(),
      removedByUid: ctx.uid, removalReasonCode, ...(removalNote === undefined ? {} : { removalNote: text(removalNote) }) });
    return { status: "removed" };
  });
}
async function browse({ db }, { categoryId, cursor }) {
  let query = db.collection("listings").where("status","==","active");
  if (categoryId !== undefined) {
    check(categories.includes(categoryId));
    query = query.where("categoryId","==",categoryId);
  }
  const { docs, next } = await page(query, cursor);
  return { items: docs.map(d => ({ listingId: d.id, ...pick(d.data(), publicFields) })), next };
}
async function mine({ db, uid }, { cursor }) {
  const query = db.collection("listings").where("ownerUid","==",uid);
  const { docs, next } = await page(query, cursor);
  return { items: docs.map(d => ({ listingId: d.id, ...pick(d.data(), [...publicFields, "removalNote"]) })), next };
}
async function detail(ctx, { listingId }) {
  const data = (await ref(ctx.db, listingId).get()).data();
  denyUnless(data && (data.status === "active" || (data.ownerUid === ctx.uid && data.status !== "removed")));
  return { listingId, ...pick(data, publicFields) };
}
async function photo(ctx, input) {
  const data = await detail(ctx, input);
  denyUnless(data.imageIds.includes(input.imageId));
  return images.read(ctx.bucket.file(path(data.ownerUid, input.listingId, input.imageId)));
}
module.exports = { draft, edit, addImage, publish, close, remove, browse, mine, detail, photo, reasons, path };
