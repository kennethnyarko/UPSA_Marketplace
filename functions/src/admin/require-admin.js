const { HttpsError } = require("firebase-functions/v2/https");
const { localAuth } = require("./local-auth");

// Pass the Firebase onCall request directly. Never pass client-supplied request.data.
async function requireAdmin(request) {
  const auth = request.auth;
  if (!auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const denied = () => new HttpsError("permission-denied", "Administrator access required.");
  if (auth.token?.admin !== true) throw denied();

  // A previously issued token can outlive removal of the account's admin claim.
  let user;
  try {
    user = await localAuth().getUser(auth.uid);
  } catch (error) {
    if (error.code === "auth/user-not-found") throw denied();
    throw new HttpsError("unavailable", "Cannot confirm administrator access.");
  }
  if (user.disabled || user.customClaims?.admin !== true) throw denied();
  return user.uid;
}

module.exports = { requireAdmin };
