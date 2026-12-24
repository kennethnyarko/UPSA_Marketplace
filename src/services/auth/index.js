import { getFirebaseClients } from "../../config/index.js";

const studentDomain = "upsamail.edu.gh";

// Browser input check only. Firebase's verified email remains authoritative.
// Return a normalized address or null. Never infer enrollment from the local part.
export function normalizeStudentEmail(input) {
  if (typeof input !== "string") return null;

  const parts = input.trim().split("@");
  if (parts.length !== 2) return null;

  const [local, domain] = parts;
  if (domain.toLowerCase() !== studentDomain) return null;
  if (!/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.\-]+$/.test(local)) return null;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;

  return local + "@" + studentDomain;
}

// A successful signup starts an unverified session. It grants no marketplace access.
export async function registerStudent({ environment, email, password } = {}) {
  const address = normalizeStudentEmail(email);
  if (!address) return { ok: false, code: "invalid-email" };
  if (typeof password !== "string" || !password.trim()) {
    return { ok: false, code: "invalid-password" };
  }

  try {
    const { auth } = await getFirebaseClients(environment);
    const { createUserWithEmailAndPassword } = await import("../../vendor/firebase-auth.js");
    const { user } = await createUserWithEmailAndPassword(auth, address, password);
    return { ok: true, emailVerified: user.emailVerified };
  } catch (error) {
    // Do not expose Firebase error details, credentials or account existence.
    if (error.code === "auth/weak-password") return { ok: false, code: "invalid-password" };
    if (error.code === "auth/invalid-email") return { ok: false, code: "invalid-email" };
    return { ok: false, code: "registration-failed" };
  }
}

// Signing in establishes identity only. Never use this result as ID approval.
export async function loginStudent({ environment, email, password } = {}) {
  const address = normalizeStudentEmail(email);
  if (!address) return { ok: false, code: "invalid-email" };
  if (typeof password !== "string" || !password.trim()) {
    return { ok: false, code: "invalid-password" };
  }

  try {
    const { auth } = await getFirebaseClients(environment);
    const { signInWithEmailAndPassword } = await import("../../vendor/firebase-auth.js");
    const { user } = await signInWithEmailAndPassword(auth, address, password);
    return { ok: true, emailVerified: user.emailVerified };
  } catch {
    // Keep unknown accounts and incorrect passwords indistinguishable to the UI.
    return { ok: false, code: "login-failed" };
  }
}

export async function logoutStudent({ environment } = {}) {
  try {
    const { auth } = await getFirebaseClients(environment);
    const { signOut } = await import("../../vendor/firebase-auth.js");
    await signOut(auth);
    return { ok: true };
  } catch {
    return { ok: false, code: "logout-failed" };
  }
}

// Call after registration or for a resend. Only Firebase can confirm verification.
export function requestStudentEmailVerification({ environment } = {}) {
  return checkStudentEmail(environment, true);
}

// Call when the student returns from Firebase's verification link.
export function refreshStudentEmailStatus({ environment } = {}) {
  return checkStudentEmail(environment, false);
}

async function checkStudentEmail(environment, sendLink) {
  const signedOut = { ok: false, code: "sign-in-required" };
  try {
    const { auth } = await getFirebaseClients(environment);
    const user = auth.currentUser;
    if (!user) return signedOut;

    const { reload, sendEmailVerification, getIdTokenResult } =
      await import("../../vendor/firebase-auth.js");
    await reload(user);
    if (auth.currentUser !== user) return signedOut;
    if (!normalizeStudentEmail(user.email)) return { ok: false, code: "invalid-email" };

    if (sendLink && !user.emailVerified) {
      await sendEmailVerification(user);
      if (auth.currentUser !== user) return signedOut;
      return { ok: true, emailVerified: false, linkRequested: true };
    }

    // Refresh stale claims after an external action. Never grant ID approval here.
    const { claims } = await getIdTokenResult(user, true);
    if (auth.currentUser !== user) return signedOut;
    const emailVerified = user.emailVerified && claims.email_verified === true &&
      claims.email === user.email;
    return { ok: true, emailVerified, linkRequested: false };
  } catch {
    return { ok: false, code: "verification-failed" };
  }
}
