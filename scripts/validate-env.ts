/**
 * PLT-006 — fail-early environment validation CLI.
 *
 *   tsx scripts/validate-env.ts --context=build|ci|cron|admin|chat|production|...
 *
 * Checks the current process env against the typed contract and exits non-zero
 * with clear, secret-free messages when a required variable is missing or
 * malformed. Also checks that scripts do not pass `override: true` to dotenv
 * (outside frozen historical/migration/ICC-pinned scripts), so an explicit
 * `DATABASE_URL` — including `""` — always wins over `.env.local`.
 *
 * The `ci` context is intentionally credential-free; production `build` remains
 * strict. Optional features that are off (absent-degrades) are printed as
 * notices, not failures.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  checkEnv,
  envCheckErrors,
  ENV_CONTEXTS,
  type EnvContext,
} from "../src/lib/env/contract";
import { loadLocalEnv, maskComments, walkFiles } from "./lib/script-utils";

/**
 * Frozen scripts retained verbatim (migration registry, ATL-020 historical
 * exceptions, or Index change-control non-validator scripts). No new entry
 * may be added here.
 */
export const FROZEN_ENV_OVERRIDE_SCRIPTS = new Set([
  // Migration registry and/or ATL-020 historical exceptions
  "scripts/backfill-methodology-version.ts",
  "scripts/backfill-upstream-vintage-labels.ts",
  "scripts/bridge-cia-legacy-to-canonical.ts",
  "scripts/create-rate-limits-table.ts",
  "scripts/repair-pulse-agreement.ts",
  "scripts/reseed-bug3-corrupted.ts",
  "scripts/seed-elections.ts",
  // Index change-control pinned non-validator scripts
  "scripts/apply-pulse-information-environment.ts",
  "scripts/calculate-ci-v2.ts",
]);

/** Return script paths under `root/scripts` that use `override: true` in code. */
export function findEnvOverrideViolations(root: string): string[] {
  const scriptsDir = path.join(root, "scripts");
  const files = walkFiles(scriptsDir, {
    extensions: [".ts", ".tsx", ".js", ".mjs", ".cjs"],
    skipDirs: ["node_modules", ".next"],
    exclude: (name) => name.endsWith(".test.ts") || name.endsWith(".test.tsx"),
  });
  const violations: string[] = [];
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    if (FROZEN_ENV_OVERRIDE_SCRIPTS.has(rel)) continue;
    const code = maskComments(readFileSync(file, "utf8"), { maskStrings: true });
    if (/\boverride\s*:\s*true\b/.test(code)) {
      violations.push(rel);
    }
  }
  return violations.sort();
}

function main(): void {
  // Load .env.local for local dev checks without overriding explicit values.
  loadLocalEnv();

  const arg = process.argv.find((a) => a.startsWith("--context="));
  const context = (arg?.slice("--context=".length) ?? "build") as EnvContext;

  if (!ENV_CONTEXTS.includes(context)) {
    console.error(
      `Unknown context '${context}'. One of: ${ENV_CONTEXTS.join(", ")}`,
    );
    process.exit(2);
  }

  const result = checkEnv(context);
  const errors = envCheckErrors(result);
  const overrideViolations = findEnvOverrideViolations(process.cwd());
  for (const rel of overrideViolations) {
    errors.push(
      `${rel}: uses override: true — use loadLocalEnv() from scripts/lib/script-utils.ts so explicit env vars (including DATABASE_URL="") win.`,
    );
  }

  if (result.degradedOff.length > 0) {
    console.log(
      `NOTICE [${context}] optional features off (absent): ${result.degradedOff.join(", ")}`,
    );
  }

  if (errors.length > 0) {
    for (const error of errors) console.error(`ERROR: ${error}`);
    console.error(
      `\nFAIL — ${errors.length} environment problem(s) for context '${context}'.`,
    );
    process.exit(1);
  }

  console.log(`PASS — required environment satisfied for context '${context}'.`);
}

const isEntry =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntry) main();
