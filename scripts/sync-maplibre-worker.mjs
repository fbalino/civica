import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const SRC_DIR = join(ROOT, "node_modules/maplibre-gl/dist");
const DEST_DIR = join(ROOT, "public/vendor/maplibre");
const WORKER_FILES = ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"];
const checkOnly = process.argv.includes("--check");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

for (const filename of WORKER_FILES) {
  const srcPath = join(SRC_DIR, filename);
  const destPath = join(DEST_DIR, filename);

  if (!existsSync(srcPath)) {
    console.error(
      `Missing MapLibre worker asset in node_modules: ${srcPath}. Run npm ci first.`,
    );
    process.exit(1);
  }

  const srcBytes = readFileSync(srcPath);
  if (checkOnly) {
    if (!existsSync(destPath)) {
      console.error(
        `Missing vendored MapLibre worker asset: ${destPath}. Run: npm run sync:maplibre-worker`,
      );
      process.exit(1);
    }
    const destBytes = readFileSync(destPath);
    if (sha256(srcBytes) !== sha256(destBytes)) {
      console.error(
        `Stale vendored MapLibre worker asset: ${destPath}. Run: npm run sync:maplibre-worker`,
      );
      process.exit(1);
    }
  } else {
    mkdirSync(dirname(destPath), { recursive: true });
    writeFileSync(destPath, srcBytes);
  }
}

console.log(
  checkOnly
    ? `✓ Vendored MapLibre worker assets match node_modules (${WORKER_FILES.join(", ")}).`
    : `Synced MapLibre worker assets to public/vendor/maplibre (${WORKER_FILES.join(", ")}).`,
);
