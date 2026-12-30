// Requires the local SDK build and authentication service from the authentication branch.
const safeErrors = new Set(["unauthenticated", "permission-denied", "invalid-argument",
  "failed-precondition", "already-exists", "unavailable", "not-found"]);

async function invoke(environment, name, data) {
  try {
    const { getFirebaseClients } = await import("../../config/index.js");
    const { functions } = await getFirebaseClients(environment);
    const { httpsCallable } = await import("../../vendor/firebase-functions.js");
    const result = await httpsCallable(functions, name)(data);
    return { ok: true, data: result.data };
  } catch (error) {
    const code = error.code?.replace(/^functions\//, "");
    return { ok: false, code: safeErrors.has(code) ? code : "unavailable" };
  }
}

export async function ensureMyStudentProfile({ environment } = {}) {
  try {
    const { refreshStudentEmailStatus } = await import("../auth/index.js");
    const status = await refreshStudentEmailStatus({ environment });
    if (!status.ok || !status.emailVerified) return { ok: false, code: "verification-required" };
    return invoke(environment, "ensureStudentProfile", {});
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

export function callMarketplace({ environment, action, input = {} } = {}) {
  return invoke(environment, "marketplace", { action, input });
}
