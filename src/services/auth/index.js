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
