/**
 * Phase F.3.5 — CLI driver for jurisdictions cache refresh.
 *
 * Wraps `refreshJurisdictionCache()` from
 * `src/lib/factbook/reconcile/cache.ts` for local + CI runs.
 * The Vercel cron at `/api/cron/factbook/refresh-cache` calls
 * the same library function.
 *
 * Usage:
 *   npm run refresh:jurisdiction-cache
 *   npx tsx scripts/refresh-jurisdiction-cache.ts --jurisdiction-id=<uuid>
 *
 * Methodology + plan: see header of cache.ts.
 */
import { loadLocalEnv } from "./lib/script-utils";
loadLocalEnv();

import { parseArgs as parseCliArgs } from "node:util";
import { db } from "../src/lib/db";
import { refreshJurisdictionCache } from "../src/lib/factbook/reconcile/cache";

interface CliArgs {
  jurisdictionId?: string;
}

function parseArgs(): CliArgs {
  const { values } = parseCliArgs({
    options: { "jurisdiction-id": { type: "string" } },
    strict: false,
  });
  const id = values["jurisdiction-id"];
  return { jurisdictionId: typeof id === "string" ? id : undefined };
}

async function main() {
  const args = parseArgs();

  console.log(
    `Phase F.3.5 — jurisdictions cache refresh${
      args.jurisdictionId ? ` (id=${args.jurisdictionId})` : ""
    }`
  );

  const summary = await refreshJurisdictionCache(db, {
    jurisdictionId: args.jurisdictionId,
    onProgress: (line) => console.log(`  ${line}`),
  });

  const elapsed = (summary.durationMs / 1000).toFixed(1);
  console.log(`\nDone in ${elapsed}s.`);
  console.log(`  Jurisdictions refreshed: ${summary.jurisdictionsRefreshed}`);
  console.log(`  Fields written:          ${summary.fieldsWritten}`);
  console.log(`  Fields cleared:          ${summary.fieldsCleared}`);
  console.log(`  Errors:                  ${summary.errors.length}`);
  if (summary.errors.length > 0) {
    console.log("  First 5 errors:");
    summary.errors.slice(0, 5).forEach((e) => console.log(`    - ${e}`));
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
