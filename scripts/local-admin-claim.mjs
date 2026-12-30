// Local operator tool only. Never export this through a callable or browser module.
import { localAuth } from "../functions/src/admin/local-auth.js";

const [action, target, operator, ...extra] = process.argv.slice(2);
const audit = { action, target, operator };
const usage = "Expected grant|revoke synthetic-admin-<id> synthetic-owner-<id>";

async function changeClaim() {
  if (extra.length || !["grant", "revoke"].includes(action) ||
      !/^synthetic-admin-[a-zA-Z0-9_-]{1,100}$/.test(target ?? "") ||
      !/^synthetic-owner-[a-zA-Z0-9_-]{1,100}$/.test(operator ?? "")) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }

  const auth = localAuth();
  const user = await auth.getUser(target);
  if (action === "grant" && user.disabled) throw new Error();
  const claims = { ...user.customClaims };
  if (action === "grant") claims.admin = true;
  else delete claims.admin;

  await auth.setCustomUserClaims(target, claims);
  const current = (await auth.getUser(target)).customClaims ?? {};
  if (action === "grant" ? current.admin !== true : Object.hasOwn(current, "admin")) {
    throw new Error();
  }
  console.log(JSON.stringify({ ...audit, result: "confirmed", at: new Date().toISOString() }));
}

try {
  await changeClaim();
} catch {
  console.error(JSON.stringify({ ...audit, result: "unconfirmed", at: new Date().toISOString() }));
  process.exitCode = 1;
}
