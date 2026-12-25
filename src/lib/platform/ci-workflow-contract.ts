/**
 * Semantic CI security and required-gate contract.
 *
 * Replaces the earlier byte-identical YAML + SHA-256 build:core lock with
 * structural invariants: fork-safe triggers, least-privilege permissions,
 * no secrets/DATABASE_URL exposure in untrusted PR CI, no failure suppression,
 * single-pass unit tests, and real provenance/build/auth gates.
 */

export const CANONICAL_CI_WORKFLOW = ".github/workflows/ci.yml";
export const RETIRED_CLAIMS_WORKFLOW = ".github/workflows/claims-docs.yml";

export const REQUIRED_CI_COMMANDS = [
  "npm ci",
  "npm run validate:ci-workflow",
  "npm run validate:secrets",
  "npm run validate:deps",
  "npm run validate:lint",
  "npm run typecheck",
  "npm run validate:design-tokens",
  "npm test",
  "npm run build:ci",
  "npx playwright install --with-deps chromium firefox webkit",
  "npm run test:e2e:browser-support",
  "npm run test:e2e:a11y",
  "npm run test:e2e -- e2e/harness.selftest.spec.ts e2e/ci-smoke.spec.ts --workers=1 --retries=0",
  "npm run test:e2e:performance",
] as const;

export type PackageScripts = Record<string, string | undefined>;
export type ClaimsGateScript = { npmScript: string };

/**
 * Extract `run:` commands inside the `jobs.verify` block.
 */
export function ciWorkflowCommandListing(source: string): string[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const verifyStart = lines.indexOf("  verify:");
  if (verifyStart < 0) return [];

  let verifyEnd = lines.length;
  for (let index = verifyStart + 1; index < lines.length; index += 1) {
    if (/^  [a-zA-Z0-9_-]+:\s*$/.test(lines[index])) {
      verifyEnd = index;
      break;
    }
  }

  return lines
    .slice(verifyStart + 1, verifyEnd)
    .filter((line) => line.startsWith("        run: "))
    .map((line) => line.slice("        run: ".length));
}

export function ciWorkflowErrors(source: string): string[] {
  const errors: string[] = [];
  const normalized = source.replace(/\r\n/g, "\n");

  if (
    !normalized.includes(
      "on:\n  push:\n    branches:\n      - main\n  pull_request:\n",
    )
  ) {
    errors.push("triggers must be push-to-main plus pull_request");
  }
  if (normalized.includes("pull_request_target:")) {
    errors.push("pull_request_target is forbidden for fork-safe CI");
  }
  if (!normalized.includes("permissions:\n  contents: read\n")) {
    errors.push("least-privilege contents: read permission is missing");
  }
  if (!normalized.includes("  cancel-in-progress: true\n")) {
    errors.push("superseded CI runs must be cancelled");
  }
  if (!/^\s+timeout-minutes:\s*(?:[1-9]|[1-5]\d|60)\s*$/m.test(normalized)) {
    errors.push("job timeout-minutes must be bounded (1..60)");
  }
  if (
    !normalized.includes("actions/checkout@v6") ||
    !normalized.includes("actions/setup-node@v6") ||
    !normalized.includes("node-version: 22") ||
    !normalized.includes("cache: npm")
  ) {
    errors.push("supported pinned actions/Node 22 npm-cache setup drifted");
  }

  const commands = ciWorkflowCommandListing(normalized);
  for (const required of REQUIRED_CI_COMMANDS) {
    if (!commands.includes(required)) {
      errors.push(`verify job omits required command: ${required}`);
    }
  }
  if (new Set(commands).size !== commands.length) {
    errors.push("verify commands must not be duplicated");
  }
  if (/\|\|\s*true(?:\s|$)/m.test(normalized)) {
    errors.push("required commands may not be neutralized with || true");
  }
  if (/^\s*(?:-\s+)?continue-on-error\s*:/m.test(normalized)) {
    errors.push("continue-on-error is forbidden at every scope and value");
  }
  if (/^\s*(?:-\s+)?if\s*:/m.test(normalized)) {
    errors.push("conditional CI steps/jobs are forbidden");
  }
  if (/\bsecrets\s*(?:\.|\[)/i.test(normalized)) {
    errors.push("secrets.* references are forbidden; CI must be fork-safe");
  }
  if (/\bDATABASE_URL\b/.test(normalized)) {
    errors.push("DATABASE_URL is forbidden in the credential-free workflow");
  }
  if (/^    env:\s*$/m.test(normalized)) {
    errors.push("job-level env is forbidden");
  }
  if (
    !normalized.includes(
      "        env:\n          E2E_WEBSERVER_CMD: npm run start\n",
    )
  ) {
    errors.push("browser smoke must own the already-built production server");
  }

  return [...new Set(errors)];
}

export function ciScriptGraphErrors(scripts: PackageScripts): string[] {
  const errors: string[] = [];
  if (scripts["validate:ci-workflow"] !== "tsx scripts/validate-ci-workflow.ts") {
    errors.push("validate:ci-workflow script drifted");
  }
  if (!scripts["prebuild"]?.includes("validate:env -- --context=build")) {
    errors.push("prebuild must validate build env");
  }
  if (!scripts["prebuild:ci"]?.includes("validate:env -- --context=ci")) {
    errors.push("prebuild:ci must validate ci env");
  }
  if (scripts.build !== "npm run build:core") {
    errors.push("build must delegate to build:core");
  }
  if (scripts["build:ci"] !== "npm run --ignore-scripts build") {
    errors.push("build:ci must run credential-free without prebuild");
  }

  const buildCore = scripts["build:core"] ?? "";
  for (const required of [
    "npm run validate:authoritative-migrations",
    "npm run validate:statement-provenance",
    "npm run validate:rights-manifest",
    "npm run validate:cron-safety",
    "npm run validate:cache-consistency",
    "npm run validate:privacy-data-handling",
    "npm run validate:claims-docs",
    "next build",
    "npm run validate:payload-budgets",
  ]) {
    if (!buildCore.includes(required)) {
      errors.push(`build:core must contain ${required}`);
    }
  }
  // The page-size check reads what `next build` wrote, so it is the only step
  // that may follow the build.
  if (!buildCore.endsWith("next build && npm run validate:payload-budgets")) {
    errors.push(
      "build:core must end with next build followed by validate:payload-budgets",
    );
  }
  if (buildCore.includes(":live")) {
    errors.push("build:core must not invoke live/database-mutating validators");
  }
  if (/DATABASE_URL|\bsecrets\b/.test(scripts["build:ci"] ?? "")) {
    errors.push("build:ci must not depend on credentials");
  }

  return errors;
}

export function ciTransitiveGateErrors(
  claimsChecks: readonly ClaimsGateScript[],
): string[] {
  return claimsChecks.length > 0
    ? []
    : ["validate:claims-docs manifest must contain at least one check"];
}
