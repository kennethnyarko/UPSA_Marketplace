const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { localAuth } = require("./admin/local-auth");
const { requireAdmin } = require("./admin/require-admin");

function check(value, code = "invalid-argument") {
  if (!value) throw new HttpsError(code, "Request could not be accepted.");
}
const denyUnless = value => check(value, "permission-denied");
const ready = value => check(value, "failed-precondition");
const now = () => FieldValue.serverTimestamp();
function id(value) {
  check(typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value));
  return value;
}
function text(value, max = Infinity) {
  check(typeof value === "string" && value.trim() && value.length <= max);
  return value.trim();
}
function fields(data, required, optional = []) {
  check(data && typeof data === "object" && !Array.isArray(data));
  check(required.every(k => Object.hasOwn(data, k)));
  check(Object.keys(data).every(k => required.includes(k) || optional.includes(k)));
}
function local() {
  const auth = localAuth();
  ready(["127.0.0.1:8080","127.0.0.1:18080"].includes(process.env.FIRESTORE_EMULATOR_HOST));
  ready(process.env.FIREBASE_STORAGE_EMULATOR_HOST === "127.0.0.1:9199");
  ready(!process.env.STORAGE_EMULATOR_HOST || process.env.STORAGE_EMULATOR_HOST === "http://127.0.0.1:9199");
  const db = getFirestore(auth.app);
  const bucket = getStorage(auth.app).bucket("demo-upsa-marketplace.appspot.com");
  return { auth, db, bucket };
}
async function caller(request, role) {
  check(request.auth, "unauthenticated");
  const ctx = local();
  const uid = id(request.auth.uid);
  if (role === "admin") await requireAdmin(request);
  else {
    const user = await ctx.auth.getUser(uid);
    denyUnless(!user.disabled);
    if (role !== "account") {
      denyUnless(user.emailVerified && request.auth.token.email_verified === true &&
        user.email === request.auth.token.email && /^[^@\s]+@upsamail\.edu\.gh$/i.test(user.email));
      ctx.indexNumber = user.email.split("@")[0];
    }
  }
  if (role === "student") {
    denyUnless(!(await ctx.db.collection("accountDeletionRequests").doc(uid).get()).exists);
  }
  return { ...ctx, uid };
}
async function active(tx, db, uid) {
  denyUnless(!(await tx.get(db.collection("accountDeletionRequests").doc(uid))).exists);
}
async function approved(tx, ctx) {
  const { db, uid, indexNumber } = ctx;
  await active(tx, db, uid);
  const student = (await tx.get(db.collection("users").doc(uid))).data();
  const verification = (await tx.get(db.collection("verification").doc(uid))).data();
  denyUnless(student?.indexNumber === indexNumber && verification?.state === "approved" && verification.decision === "approved" &&
    verification.cleanupStatus === "complete");
}
function pick(data, keys) {
  return Object.fromEntries(keys.filter(k => Object.hasOwn(data,k)).map(k =>
    [k, data[k] instanceof Timestamp ? data[k].toMillis() : data[k]]));
}
async function page(query, cursor, time = "createdAt", count = 20) {
  query = query.orderBy(time, "desc").orderBy("__name__", "desc");
  if (cursor !== undefined) {
    fields(cursor, ["seconds","nanoseconds","id"]);
    check(Number.isSafeInteger(cursor.seconds) && Number.isInteger(cursor.nanoseconds) &&
      cursor.nanoseconds >= 0 && cursor.nanoseconds < 1e9);
    query = query.startAfter(new Timestamp(cursor.seconds, cursor.nanoseconds), id(cursor.id));
  }
  const documents = (await query.limit(count + 1).get()).docs;
  const docs = documents.slice(0,count);
  const last = docs.at(-1);
  const stamp = last?.get(time);
  return { docs, next: documents.length > count ?
    { seconds: stamp.seconds, nanoseconds: stamp.nanoseconds, id: last.id } : null };
}
module.exports = { check, ready, denyUnless, now, id, text, fields, local, caller,
  active, approved, pick, page, Timestamp, FieldValue };
