import { cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputDirectory = join(projectRoot, "dist");
const sourceFolders = [
  "pages",
  "components",
  "styles",
  "services",
  "state",
  "utils",
  "config",
];
const browserFileExtensions = new Set([".html", ".css", ".js"]);

async function keepBrowserFiles(sourcePath) {
  const entry = await lstat(sourcePath);
  if (entry.isDirectory()) return true;
  return browserFileExtensions.has(extname(sourcePath).toLowerCase());
}

async function keepPublicAsset(sourcePath) {
  const entry = await lstat(sourcePath);
  return entry.isDirectory() || !sourcePath.endsWith(".gitkeep");
}

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });

for (const folder of sourceFolders) {
  await cp(join(projectRoot, "src", folder), join(outputDirectory, folder), {
    recursive: true,
    filter: keepBrowserFiles,
  });
}

for (const folder of ["assets", "favicon"]) {
  await cp(join(projectRoot, "public", folder), join(outputDirectory, folder), {
    recursive: true,
    filter: keepPublicAsset,
  });
}

await cp(
  join(projectRoot, "src", "pages", "public", "landing.html"),
  join(outputDirectory, "index.html"),
);


// Serve only the five browser modules already installed in the locked Firebase SDK.
// Their shared app import must resolve locally, even without internet access.
const vendor = join(outputDirectory, "vendor");
await mkdir(vendor, { recursive: true });
for (const service of ["app", "auth", "firestore", "storage", "functions"]) {
  const filename = `firebase-${service}.js`;
  const source = await readFile(join(projectRoot, "node_modules", "firebase", filename), "utf8");
  const local = source.replaceAll(
    "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js",
    "./firebase-app.js"
  );
  if (service !== "app" && local === source) {
    throw new Error(`Check shared Firebase SDK import in ${filename}`);
  }
  await writeFile(join(vendor, filename), local);
}
