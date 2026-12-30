const { getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const projectId = "demo-upsa-marketplace";

function localAuth() {
  if (process.env.GCLOUD_PROJECT !== projectId ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
    throw new Error("Explicit local demo Auth configuration required.");
  }
  const name = "local-admin-auth";
  const app = getApps().find(candidate => candidate.name === name) ??
    initializeApp({ projectId }, name);
  if (app.options.projectId !== projectId) throw new Error("Unexpected project.");
  return getAuth(app);
}

module.exports = { localAuth };
