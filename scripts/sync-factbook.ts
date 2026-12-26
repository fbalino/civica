/**
 * Runs one country-fact sync by hand. The scheduled runs use the same library
 * functions through /api/cron/factbook/*.
 *
 *   npm run sync:factbook -- <source> [--dry-run] [--fact=<fact-key>] [flags]
 *   npm run sync:factbook -- --help
 *
 * Without --dry-run it writes to the database in DATABASE_URL and, when the
 * whole run succeeds, records the source as refreshed. An injected
 * DATABASE_URL wins over .env.local. Exits 1 if the source reported any error.
 */
import { loadLocalEnv } from "./lib/script-utils";

import {
  parseFactbookSyncArgs,
  FACTBOOK_SYNC_USAGE,
  type FactbookSyncRequest,
} from "../src/lib/factbook/reconcile/manual-sync";

async function run({ source, options }: FactbookSyncRequest): Promise<number> {
  loadLocalEnv();
  const { db } = await import("../src/lib/db");
  console.log(`${source.label}${options.dryRun ? " (dry run)" : ""}`);
  const sync = await source.load();
  const { errors = [], ...summary } = await sync(db, {
    ...options,
    onProgress: (line: string) => console.log(`  ${line}`),
  });

  console.log("\nSummary");
  for (const [name, value] of Object.entries(summary)) {
    if (value === null || typeof value !== "object") {
      console.log(`  ${name}: ${value}`);
      continue;
    }
    console.log(`  ${name}:`);
    for (const [key, row] of Object.entries(value)) {
      console.log(`    ${key}: ${describe(row)}`);
    }
  }
  for (const error of errors) console.error(`  ! ${error}`);
  return errors.length > 0 ? 1 : 0;
}

/** Counters on one line, without the zeros and blanks. */
function describe(row: unknown): string {
  if (row === null || typeof row !== "object") return String(row);
  return Object.entries(row)
    .filter(([, value]) => value !== null && value !== undefined && value !== 0 && value !== "")
    .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : value}`)
    .join(" ");
}

const args = process.argv.slice(2);
if (args.length === 0 || args.includes("--help")) {
  console.log(FACTBOOK_SYNC_USAGE);
} else {
  const request = parseFactbookSyncArgs(args);
  if ("problem" in request) {
    console.error(`${request.problem}\n\n${FACTBOOK_SYNC_USAGE}`);
    process.exitCode = 2;
  } else {
    run(request)
      .then((code) => process.exit(code))
      .catch((error) => {
        console.error(`${request.source.label} failed:`, error);
        process.exit(1);
      });
  }
}
