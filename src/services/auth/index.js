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
