/**
 * Security and required-gate contract for the GitHub Actions workflow.
 *
 * The workflow is parsed, and everything in it must be on a list below: job and
 * step keys, `if:` conditions, `${{ }}` expressions, environment values,
 * actions, and commands. Anything unlisted fails, so a new permission, secret,
 * conditional skip, or neutralised command cannot arrive unnoticed. Extending
 * CI means extending a list here on purpose.
 */
import { isDeepStrictEqual } from "node:util";

import matter from "gray-matter";

import { buildCoreRuns } from "./gate-registry";

export const CANONICAL_CI_WORKFLOW = ".github/workflows/ci.yml";
export const RETIRED_CLAIMS_WORKFLOW = ".github/workflows/claims-docs.yml";

/** The branch ruleset requires a check with exactly this name. */
export const AGGREGATE_JOB = "verify";

const SHARDED_TESTS = "npm test -- --test-shard=${{ matrix.shard }}";

/** Checks: each one runs in exactly one job. */
export const REQUIRED_CI_COMMANDS = [
  "npm run validate:secrets",
  "npm run validate:ci-gates",
  "npm run validate:ci-workflow",
  "npm run validate:deps",
  "npm run validate:design-tokens",
  "npm run validate:lint",
  "npm run typecheck",
  SHARDED_TESTS,
  "npm run test:e2e:smoke",
  "npm run test:e2e:route-auth",
  "npm run test:e2e:a11y",
  "npm run test:e2e:performance",
  "npm run test:e2e:navigation-assets",
  "npm run test:e2e:browser-support",
] as const;

const INSTALL = "npm ci";
const PRODUCTION_BUILD = "npm exec -- next build";
const BROWSER_SUITE = /^npm run test:e2e:/;

/** Preparation that any job may repeat. */
const SETUP_COMMANDS: readonly string[] = [
  INSTALL,
  PRODUCTION_BUILD,
  "npx playwright install --with-deps --only-shell chromium",
  "npx playwright install --with-deps --only-shell chromium firefox webkit",
];

/**
 * A job may leave images out of its checkout only when none of its checks reads
 * them; a check that lists artwork would pass on an empty folder.
 */
const IMAGE_FREE_CHECKOUT = "/*\n!*.webp\n!*.png\n";
const IMAGE_FREE_COMMANDS: readonly string[] = [
  INSTALL,
  "npm run validate:ci-workflow",
  "npm run validate:deps",
  "npm run validate:design-tokens",
  "npm run validate:lint",
  "npm run typecheck",
];

const RUN_ALWAYS = "${{ always() }}";
/** Conditions are tied to the one action that may carry them. */
const STEP_CONDITIONS: Readonly<Record<string, string>> = {
  "actions/upload-artifact": "${{ failure() }}",
  "actions/cache/save":
    "${{ github.ref == 'refs/heads/main' && steps.npm-cache.outputs.cache-hit != 'true' }}",
};

const JOB_RESULTS = "${{ join(needs.*.result, ' ') }}";
const CONCURRENCY_GROUP = "civica-ci-${{ github.event.pull_request.number || github.sha }}";

const ALLOWED_EXPRESSIONS: ReadonlySet<string> = new Set([
  RUN_ALWAYS,
  ...Object.values(STEP_CONDITIONS),
  JOB_RESULTS,
  "${{ github.event.pull_request.number || github.sha }}",
  "${{ matrix.shard }}",
  "${{ strategy.job-index }}",
  "${{ github.job }}",
  "${{ runner.os }}",
  "${{ hashFiles('package-lock.json') }}",
]);

const STEP_ENVIRONMENT: Readonly<Record<string, string>> = {
  ONNXRUNTIME_NODE_INSTALL: "skip",
  E2E_WEBSERVER_CMD: "npm run start",
  CI_TYPES_CHECKED_SEPARATELY: "1",
  JOB_RESULTS,
};

/** Official actions and the inputs each may receive. */
const ACTION_INPUTS: Readonly<Record<string, readonly string[]>> = {
  "actions/checkout": ["persist-credentials", "sparse-checkout", "sparse-checkout-cone-mode"],
  "actions/setup-node": ["node-version", "package-manager-cache"],
  "actions/cache/restore": ["path", "key"],
  "actions/cache/save": ["path", "key"],
  "actions/upload-artifact": ["name", "path", "if-no-files-found", "retention-days"],
};

const WORKFLOW_KEYS = ["name", "on", "permissions", "concurrency", "jobs"];
const JOB_KEYS = ["runs-on", "timeout-minutes", "strategy", "steps"];
const AGGREGATE_JOB_KEYS = ["if", "needs", "runs-on", "timeout-minutes", "steps"];
const STEP_KEYS = ["id", "name", "if", "uses", "with", "env", "run", "timeout-minutes"];
const MAX_JOB_MINUTES = 30;

type YamlMap = Record<string, unknown>;
type Step = {
  name?: string;
  if?: string;
  uses?: string;
  run?: string;
  env?: YamlMap;
  with?: YamlMap;
};
type Job = YamlMap & { steps: Step[] };

export type PackageScripts = Record<string, string | undefined>;
export type ClaimsGateScript = { npmScript: string };

function isMap(value: unknown): value is YamlMap {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownKeys(value: YamlMap, allowed: readonly string[]): string[] {
  return Object.keys(value).filter((key) => !allowed.includes(key));
}

/**
 * gray-matter is the YAML parser this project already depends on. It also
 * resolves anchors, so a step reused through an alias is checked in every job.
 */
function parseWorkflow(source: string): YamlMap | null {
  if (/^---/m.test(source)) return null;
  try {
    const { data } = matter(`---\n${source}\n---\n`);
    return isMap(data.jobs) ? data : null;
  } catch {
    return null;
  }
}

function jobsOf(workflow: YamlMap): [string, Job][] {
  return Object.entries(workflow.jobs as YamlMap).map(([id, job]) => {
    const map = isMap(job) ? job : {};
    const steps = Array.isArray(map.steps) ? map.steps.filter(isMap) : [];
    return [id, { ...map, steps } as Job];
  });
}

function commandsOf(job: Job): string[] {
  return job.steps.flatMap((step) => (typeof step.run === "string" ? [step.run] : []));
}

/** Every check command with the job that runs it, in file order. */
export function ciWorkflowCommandListing(source: string): { job: string; command: string }[] {
  const workflow = parseWorkflow(source);
  if (!workflow) return [];
  return jobsOf(workflow)
    .filter(([id]) => id !== AGGREGATE_JOB)
    .flatMap(([job, definition]) =>
      commandsOf(definition)
        .filter((command) => !SETUP_COMMANDS.includes(command))
        .map((command) => ({ job, command })),
    );
}

/** Passes only for exactly one "success" per job: failure, cancelled, skipped, and a missing result all fail. */
export function aggregateCommand(jobCount: number): string {
  const expected = Array(jobCount).fill("success").join(" ");
  return `echo "$JOB_RESULTS" && test "$JOB_RESULTS" = "${expected}"`;
}

function stepErrors(step: Step): string[] {
  const errors: string[] = [];
  const label = step.name ?? step.uses ?? step.run ?? "unnamed step";
  const fail = (message: string) => errors.push(`"${label}": ${message}`);

  for (const key of unknownKeys(step as YamlMap, STEP_KEYS)) fail(`step key ${key} is not allowed`);
  for (const [name, value] of Object.entries(step.env ?? {})) {
    if (STEP_ENVIRONMENT[name] !== value) fail(`environment value ${name} is not registered`);
  }
  if ((step.uses === undefined) === (step.run === undefined)) {
    fail("a step must have either uses or run");
  }

  const action = step.uses?.split("@")[0] ?? "";
  if (step.if !== undefined && step.if !== STEP_CONDITIONS[action]) {
    fail(`condition ${step.if} is not allowed here`);
  }
  if (step.uses === undefined) return errors;

  const inputs = step.with ?? {};
  if (!Object.hasOwn(ACTION_INPUTS, action)) {
    fail(`${action} is not a registered official action`);
    return errors;
  }
  for (const key of unknownKeys(inputs, ACTION_INPUTS[action])) {
    fail(`input ${key} is not allowed for ${action}`);
  }
  if (STEP_CONDITIONS[action] !== undefined && step.if === undefined) {
    fail(`${action} must keep its condition`);
  }
  if (action === "actions/checkout" && inputs["persist-credentials"] !== false) {
    fail("checkout must not leave a token in the working copy");
  }
  if (
    action === "actions/setup-node" &&
    !isDeepStrictEqual(inputs, { "node-version": 22, "package-manager-cache": false })
  ) {
    fail("Node must be 22 with setup-node's own cache off");
  }
  return errors;
}

function boundedMinutes(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MAX_JOB_MINUTES;
}

function strategyErrors(job: Job): string[] {
  const usesShards = commandsOf(job).includes(SHARDED_TESTS);
  if (job.strategy === undefined) return usesShards ? ["the unit tests need a shard matrix"] : [];
  const { strategy } = job;
  const shards =
    isMap(strategy) && isMap(strategy.matrix) && Array.isArray(strategy.matrix.shard)
      ? strategy.matrix.shard
      : [];
  const complete = shards.map((_, index) => `${index + 1}/${shards.length}`);
  return shards.length > 0 &&
    usesShards &&
    isDeepStrictEqual(strategy, { "fail-fast": false, matrix: { shard: complete } })
    ? []
    : ["a matrix may only split the unit tests, and must list every shard"];
}

function checkJobErrors(job: Job): string[] {
  const errors = unknownKeys(job, JOB_KEYS).map((key) => `job key ${key} is not allowed`);
  errors.push(...strategyErrors(job));

  const commands = commandsOf(job);
  for (const command of commands) {
    const known =
      SETUP_COMMANDS.includes(command) ||
      (REQUIRED_CI_COMMANDS as readonly string[]).includes(command);
    if (!known) errors.push(`command is not registered: ${command}`);
  }
  if (commands[0] !== INSTALL) errors.push(`the first command must be ${INSTALL}`);

  for (const step of job.steps) {
    const patterns = step.with?.["sparse-checkout"];
    if (patterns === undefined) continue;
    if (patterns !== IMAGE_FREE_CHECKOUT || step.with?.["sparse-checkout-cone-mode"] !== false) {
      errors.push("a partial checkout may leave out images and nothing else");
    }
    for (const command of commands) {
      if (!IMAGE_FREE_COMMANDS.includes(command)) {
        errors.push(`needs the full checkout: ${command}`);
      }
    }
  }

  const firstSuite = job.steps.findIndex((step) => BROWSER_SUITE.test(step.run ?? ""));
  if (firstSuite >= 0) {
    const build = job.steps.findIndex((step) => step.run === PRODUCTION_BUILD);
    if (build < 0 || build > firstSuite) {
      errors.push("browser suites need a production build earlier in the same job");
    }
    for (const step of job.steps) {
      if (BROWSER_SUITE.test(step.run ?? "") && step.env?.E2E_WEBSERVER_CMD === undefined) {
        errors.push(`"${step.name}" must start the server this job built`);
      }
    }
  }
  return errors;
}

function aggregateJobErrors(job: Job | undefined, otherJobs: readonly string[]): string[] {
  if (!job) return [`the required job ${AGGREGATE_JOB} is missing`];
  const errors = unknownKeys(job, AGGREGATE_JOB_KEYS).map((key) => `job key ${key} is not allowed`);
  if (job.if !== RUN_ALWAYS) {
    errors.push("must run with always(); GitHub counts a skipped required check as passing");
  }
  const needs = Array.isArray(job.needs) ? job.needs.map(String) : [];
  if (!isDeepStrictEqual([...needs].sort(), [...otherJobs].sort())) {
    errors.push("needs must list every other job exactly once");
  }
  const [step] = job.steps;
  if (
    job.steps.length !== 1 ||
    step.env?.JOB_RESULTS !== JOB_RESULTS ||
    step.run !== aggregateCommand(otherJobs.length)
  ) {
    errors.push("must have one step that requires every job result to be success");
  }
  return errors;
}

export function ciWorkflowErrors(source: string): string[] {
  const normalized = source.replace(/\r\n/g, "\n");
  const workflow = parseWorkflow(normalized);
  if (!workflow) return ["the workflow is not a single valid YAML document with jobs"];

  const errors = unknownKeys(workflow, WORKFLOW_KEYS).map(
    (key) => `workflow key ${key} is not allowed`,
  );
  if (!isDeepStrictEqual(workflow.on, { push: { branches: ["main"] }, pull_request: null })) {
    errors.push("triggers must be push-to-main plus pull_request");
  }
  if (!isDeepStrictEqual(workflow.permissions, { contents: "read" })) {
    errors.push("permissions must be exactly contents: read");
  }
  if (
    !isDeepStrictEqual(workflow.concurrency, { group: CONCURRENCY_GROUP, "cancel-in-progress": true })
  ) {
    errors.push("concurrency must replace pull-request runs and never cancel a main run");
  }

  for (const expression of normalized.match(/\$\{\{[\s\S]*?\}\}/g) ?? []) {
    if (!ALLOWED_EXPRESSIONS.has(expression)) {
      errors.push(`expression is not registered: ${expression}`);
    }
  }
  if (/\bDATABASE_URL\b/.test(normalized)) {
    errors.push("DATABASE_URL is forbidden in the credential-free workflow");
  }
  // The version comment is what Dependabot updates and what a reviewer reads.
  for (const [line] of normalized.matchAll(/^.*\buses:.*$/gm)) {
    if (!/uses: actions\/[\w/-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(line)) {
      errors.push(`action must be pinned to a commit hash with a version comment: ${line.trim()}`);
    }
  }

  const jobs = jobsOf(workflow);
  const checkJobs = jobs.filter(([id]) => id !== AGGREGATE_JOB);
  for (const [id, job] of jobs) {
    const found = job.steps.flatMap(stepErrors);
    if (job["runs-on"] !== "ubuntu-latest") found.push("must use the GitHub-hosted ubuntu-latest");
    if (!boundedMinutes(job["timeout-minutes"])) {
      found.push(`timeout-minutes must be between 1 and ${MAX_JOB_MINUTES}`);
    }
    if (id !== AGGREGATE_JOB) found.push(...checkJobErrors(job));
    errors.push(...found.map((error) => `job ${id}: ${error}`));
  }
  errors.push(
    ...aggregateJobErrors(
      jobs.find(([id]) => id === AGGREGATE_JOB)?.[1],
      checkJobs.map(([id]) => id),
    ).map((error) => `job ${AGGREGATE_JOB}: ${error}`),
  );

  const commands = ciWorkflowCommandListing(normalized).map(({ command }) => command);
  for (const required of REQUIRED_CI_COMMANDS) {
    const runs = commands.filter((command) => command === required).length;
    if (runs !== 1) errors.push(`must run exactly once, runs ${runs} times: ${required}`);
  }
  return [...new Set(errors)];
}

export function ciScriptGraphErrors(scripts: PackageScripts): string[] {
  const errors: string[] = [];
  for (const [name, command] of Object.entries({
    test: "node --import tsx scripts/run-unit-tests.ts",
    // Route types are generated first, so this covers everything the type pass
    // inside `next build` covers; the CI build skips that pass.
    typecheck: "next typegen && tsc --noEmit",
    build: "npm run build:core",
    "build:ci": "npm run --ignore-scripts build",
    "validate:ci-workflow": "tsx scripts/validate-ci-workflow.ts",
    "validate:ci-gates": "tsx scripts/run-gates.ts ci",
    "test:e2e:smoke":
      "playwright test e2e/harness.selftest.spec.ts e2e/ci-smoke.spec.ts --workers=1 --retries=0",
    "test:e2e:route-auth":
      "playwright test e2e/qa-005-route-authorization.spec.ts --workers=1 --retries=0",
  })) {
    if (scripts[name] !== command) errors.push(`script ${name} must equal: ${command}`);
  }
  if (!scripts["prebuild"]?.includes("validate:env -- --context=build")) {
    errors.push("prebuild must validate build env");
  }
  if (!scripts["prebuild:ci"]?.includes("validate:env -- --context=ci")) {
    errors.push("prebuild:ci must validate ci env");
  }
  for (const gate of [
    "validate:authoritative-migrations",
    "validate:statement-provenance",
    "validate:rights-manifest",
    "validate:cron-safety",
    "validate:cache-consistency",
    "validate:privacy-data-handling",
    "validate:release-consistency",
  ]) {
    if (!buildCoreRuns(scripts, gate)) errors.push(`build:core must run ${gate}`);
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
