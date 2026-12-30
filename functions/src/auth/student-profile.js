const { getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { HttpsError, onCall } = require("firebase-functions/v2/https");

const projectId = "demo-upsa-marketplace";

function localApp() {
  if (process.env.FUNCTIONS_EMULATOR !== "true" ||
      process.env.GCLOUD_PROJECT !== projectId ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      !["127.0.0.1:8080", "127.0.0.1:18080"].includes(process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new HttpsError("failed-precondition", "Local emulators required.");
  }
  return getApps().find(app => app.name === "profiles") ??
    initializeApp({ projectId }, "profiles");
}

function verifiedIndex(account, token) {
  const email = account.email?.trim();
  const parts = email?.split("@");
  if (account.disabled || !account.emailVerified || token.email_verified !== true ||
      token.email !== account.email || parts?.length !== 2 || !parts[0] ||
      /\s/.test(email) || parts[1].toLowerCase() !== "upsamail.edu.gh") {
    throw new HttpsError("permission-denied", "A verified UPSA email is required.");
  }
  return parts[0];
}

// Retries must never rewrite identity or reset timestamps.
exports.ensureStudentProfile = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError("unauthenticated", "Sign in first.");
  if (data === null || typeof data !== "object" || Array.isArray(data) || Object.keys(data).length) {
    throw new HttpsError("invalid-argument", "Send an empty object.");
  }

  const app = localApp();
  let account;
  try {
    account = await getAuth(app).getUser(auth.uid);
  } catch (error) {
    if (error.code === "auth/user-not-found") throw new HttpsError("unauthenticated", "Sign in first.");
    throw new HttpsError("unavailable", "Cannot check account.");
  }
  const indexNumber = verifiedIndex(account, auth.token);
  const db = getFirestore(app);
  const profile = db.collection("users").doc(account.uid);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(profile);
    if (snapshot.exists) {
      const existing = snapshot.data();
      if (existing.indexNumber !== indexNumber || Object.keys(existing).length !== 3 ||
          !(existing.createdAt instanceof Timestamp) || !(existing.updatedAt instanceof Timestamp)) {
        throw new HttpsError("failed-precondition", "Profile requires review.");
      }
      return { created: false };
    }
    transaction.create(profile, {
      indexNumber,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { created: true };
  });
});
