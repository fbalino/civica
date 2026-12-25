import {
  CLAIMS_DOCS_GATE_MANIFEST,
  type GateManifest,
} from "../ci/claims-docs-gate";

/**
 * The gates behind `npm run build:core`, `npm run validate:claims-docs`, the
 * GitHub `gates` job and the pull-request preview build. `scripts/run-gates.ts` executes a set.
 *
 * A gate is the argument list of one `npm run` command. Gates in a set run at
 * the same time and in no particular order, so a gate must only read the
 * repository: anything that writes files or depends on another gate does not
 * belong here.
 */

const BUILD_GATES = [
  "validate:design-tokens",
  "validate:design-system",
  "validate:authoritative-migrations",
  "validate:migrations",
  "validate:migration-preflight",
  "validate:statement-provenance",
  "validate:numeric-quarantine",
  "validate:fact-read-selection",
  "validate:candidate-vintages",
  "validate:temporal-metadata",
  "validate:data-value-states",
  "validate:research-evidence-retention",
  "validate:sync-freshness",
  "validate:atlas-change-history-writers",
  "validate:atlas-data-error-reports",
  "validate:production-adapters",
  "validate:source-input-manifest",
  "validate:rights-manifest",
  "validate:publisher-attribution",
  "validate:jurisdiction-status",
  "validate:jurisdiction-directory",
  "validate:fact-coverage",
  "validate:source-coverage",
  "validate:source-precedence",
  "validate:party-identity",
  "validate:stable-identifiers",
  "validate:derivation-versions",
  "validate:cron-safety",
  "validate:cache-consistency",
  "validate:release-consistency",
  "validate:query-budgets",
  "validate:route-performance-telemetry",
  "validate:privacy-data-handling",
  "validate:route-io-policy",
  "validate:rate-limit-policy",
  "validate:api-docs",
  "validate:route-inventory",
  "validate:internationalization",
  "validate:editorial-illustrations",
  "validate:blog-media",
  "validate:alt-text-policy",
  "validate:landmarks",
  // The Index: what changed is on record, and the checks that record declares.
  "validate:index-change-control",
  "validate:ci-current-release",
  "validate:ci-ranking",
  "validate:ci-release-selection",
  "validate:ci-research-panel",
  "validate:ci-series-provenance",
  "validate:index-disposition",
  "validate:index-quarantine",
] as const;

/** Checks the newest Index record declares that no gate runs, each with its reason. */
export const INDEX_CHECKS_NOT_RUN: Readonly<Record<string, string>> = {
  "validate:governance-evidence-review-packet":
    "The frozen reviewer packet holds the hashes of product code from before the redesign. It passes again with its next edition.",
};

/** The `prebuild:ci` gates, which `npm run build:ci` runs before the build set. */
const CI_PREBUILD_GATES = [
  "validate:env -- --context=ci",
  "validate:build-prereqs",
] as const;

/**
 * What a pull-request preview runs: the `prebuild` gates, plus the gates that
 * behave differently when DATABASE_URL is set, which the credential-free
 * GitHub run therefore cannot cover.
 */
const PREVIEW_GATES = [
  "validate:env -- --context=build",
  "validate:build-prereqs",
  "validate:jurisdiction-directory",
  "validate:content-templates",
] as const;

export type GateSet = {
  gates: readonly string[];
  /** Set when the results must also satisfy the claims-and-documentation manifest. */
  claims?: GateManifest;
};

const CLAIMS_GATES = CLAIMS_DOCS_GATE_MANIFEST.checks.map((check) => check.npmScript);
// The claims manifest shares gates with the build list; each runs once.
const ALL_BUILD_GATES = [...new Set<string>([...BUILD_GATES, ...CLAIMS_GATES])];

export const GATE_SETS = {
  build: { gates: ALL_BUILD_GATES, claims: CLAIMS_DOCS_GATE_MANIFEST },
  ci: {
    gates: [...CI_PREBUILD_GATES, ...ALL_BUILD_GATES],
    claims: CLAIMS_DOCS_GATE_MANIFEST,
  },
  claims: { gates: CLAIMS_GATES, claims: CLAIMS_DOCS_GATE_MANIFEST },
  preview: { gates: PREVIEW_GATES },
} as const satisfies Record<string, GateSet>;

export type GateSetName = keyof typeof GATE_SETS;

export function isGateSetName(name: string | undefined): name is GateSetName {
  return name !== undefined && Object.hasOwn(GATE_SETS, name);
}

/**
 * Whether `npm run build:core` really runs a gate: the script must be the
 * parallel gate run followed by `next build` and the size check on the pages it
 * wrote, and the gate must be in its set. The size check is not a gate, because
 * gates run before there is a build to measure.
 */
export function buildCoreRuns(
  scripts: Readonly<Record<string, string | undefined>>,
  gate: string,
): boolean {
  return (
    scripts["build:core"] ===
      "npm run validate:build-gates && next build && npm run validate:payload-budgets" &&
    scripts["validate:build-gates"] === "tsx scripts/run-gates.ts build" &&
    GATE_SETS.build.gates.includes(gate)
  );
}
