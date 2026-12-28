// Temporary integration rehearsal for the separate, unmerged backend branches.
// Run only from this repository, with the listed local ports free.
import { execFileSync, spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const sandbox = await mkdtemp(join(tmpdir(), "upsa-demo-"));
const auth = "ce38047";
const profile = "e8cd00b";
const rules = "74b1191";
function snapshot(commit, file) {
  return execFileSync("git", ["show", commit + ":" + file], { cwd: root, encoding: "utf8" });
}
async function write(file, body) {
  const target = join(sandbox, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, body);
}
function run(executable, args) {
  const result = spawnSync(executable, args, { cwd: sandbox, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Snapshot check failed");
}
try {
  for (const dir of ["functions/src", "tests", "firebase", "src"]) {
    await cp(resolve(root, dir), join(sandbox, dir), { recursive: true,
      filter: path => !path.split("/").some(part => part.startsWith(".") && part !== ".gitkeep") });
  }
  for (const dir of ["assets","favicon"]) await mkdir(join(sandbox,"public",dir), { recursive: true });
  for (const dir of ["node_modules", "functions/node_modules"]) {
    await symlink(join(root, dir), join(sandbox, dir), "dir");
  }
  for (const file of ["package.json","functions/package.json","functions/package-lock.json","scripts/local-admin-claim.mjs"]) {
    await write(file, await readFile(join(root, file)));
  }
  for (const file of ["scripts/build-static.mjs","src/config/index.js","src/services/auth/index.js",
    "tests/unit/student-email.test.mjs", ...["student-verification","student-password-reset",
      "student-registration","student-session","marketplace-access","firebase-environment"]
      .map(name => "tests/integration/" + name + ".test.mjs")]) {
    await write(file, snapshot(auth, file).replace("firestore, host, 8080", "firestore, host, 18080"));
  }
  for (const file of ["functions/src/auth/student-profile.js","tests/integration/student-profile.test.mjs"]) {
    await write(file, snapshot(profile, file).replaceAll("127.0.0.1:8080","127.0.0.1:18080"));
  }
  for (const file of ["firebase/firestore.rules","tests/security/firestore-baseline.test.mjs",
    "tests/security/storage-baseline.test.mjs"]) {
    await write(file, snapshot(rules, file).replace("port: 8080","port: 18080"));
  }
  const entry = "functions/src/index.js";
  await write(entry, await readFile(join(root, entry), "utf8") + snapshot(profile, entry));
  const config = JSON.parse(await readFile(join(root, "firebase.json"), "utf8"));
  config.emulators.firestore = { port: 18080, websocketPort: 19150 };
  config.emulators.ui.enabled = false;
  await write("firebase.json", JSON.stringify(config));
  run(process.execPath, ["scripts/build-static.mjs"]);
  run(join(root, "node_modules/.bin/firebase"), ["emulators:exec","--project","demo-upsa-marketplace",
    "--only","auth,firestore,storage,functions,hosting",
    "node --test --test-concurrency=1 tests/unit/*.test.mjs tests/integration/*.test.mjs tests/security/*.test.mjs tests/e2e/*.test.mjs"]);
} finally {
  // Only remove this process's newly created scratch directory, never the checkout.
  await rm(sandbox, { recursive: true, force: true });
}
