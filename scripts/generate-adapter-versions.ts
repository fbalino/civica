/**
 * Build-time generator for reconciliation resolver and source-adapter hashes.
 * Eliminates runtime `readFileSync("src/lib/...")` calls inside serverless routes
 * (such as `/api/cron/factbook/snapshot-vintage`).
 *
 * Usage:
 *   tsx scripts/generate-adapter-versions.ts          # write checked JSON
 *   tsx scripts/generate-adapter-versions.ts --check  # verify up to date
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  adapterVersion,
  productionPipelineContracts,
} from "../src/lib/data/source-input-manifest";

export const ADAPTER_VERSIONS_OUTPUT_PATH =
  "src/lib/data/adapter-versions.generated.json";

export const RESOLVER_VERSION_FILES = [
  "src/lib/factbook/reconcile/resolver.ts",
  "src/lib/factbook/reconcile/fact-keys.ts",
  "src/lib/factbook/reconcile/types.ts",
  "src/lib/data/growth-methodology.ts",
] as const;

export interface AdapterVersionsSnapshot {
  schemaVersion: "adapter-versions/v1";
  resolverFiles: readonly string[];
  resolverVersionHash: string;
  sourceAdapterHashes: Record<string, string>;
}

function plainHash(value: string): string {
  return value.startsWith("sha256:") ? value.slice(7) : value;
}

export function buildAdapterVersionsSnapshot(): AdapterVersionsSnapshot {
  const pipelines = productionPipelineContracts();
  const sourceIds = [
    ...new Set(pipelines.flatMap((pipeline) => [...pipeline.sourceIds])),
  ].sort();

  const sourceAdapterHashes: Record<string, string> = {};
  for (const sourceId of sourceIds) {
    const paths = [
      ...new Set(
        pipelines
          .filter((pipeline) => pipeline.sourceIds.includes(sourceId))
          .flatMap((pipeline) => [...pipeline.implementationPaths]),
      ),
    ].sort();
    if (paths.length === 0) continue;
    sourceAdapterHashes[sourceId] = plainHash(adapterVersion(paths));
  }

  return {
    schemaVersion: "adapter-versions/v1",
    resolverFiles: [...RESOLVER_VERSION_FILES],
    resolverVersionHash: plainHash(adapterVersion(RESOLVER_VERSION_FILES)),
    sourceAdapterHashes,
  };
}

function main(): void {
  const checkOnly = process.argv.includes("--check");
  const expected = buildAdapterVersionsSnapshot();
  const rendered = `${JSON.stringify(expected, null, 2)}\n`;
  const target = path.join(process.cwd(), ADAPTER_VERSIONS_OUTPUT_PATH);

  if (checkOnly) {
    const actual = JSON.parse(readFileSync(target, "utf8"));
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      console.error(
        `FAILED — ${ADAPTER_VERSIONS_OUTPUT_PATH} has drifted; run npm run generate:adapter-versions.`,
      );
      process.exit(1);
    }
    console.log(
      `PASS — ${ADAPTER_VERSIONS_OUTPUT_PATH} is current (${Object.keys(expected.sourceAdapterHashes).length} sources).`,
    );
    return;
  }

  writeFileSync(target, rendered, "utf8");
  console.log(
    `Wrote ${ADAPTER_VERSIONS_OUTPUT_PATH} (${Object.keys(expected.sourceAdapterHashes).length} sources, resolver=${expected.resolverVersionHash.slice(0, 12)}).`,
  );
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isEntrypoint) {
  main();
}
