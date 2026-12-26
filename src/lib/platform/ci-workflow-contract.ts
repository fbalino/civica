/**
 * Security and required-gate contract for the GitHub Actions workflow.
 *
 * The rules apply to the parsed workflow, because GitHub evaluates it after YAML
 * has resolved quoting and escapes. Each of these must be on a list below: job
 * and step keys, `if:` conditions, `${{ }}` expressions, environment values,
 * actions with their inputs, and commands. Extending CI means extending a list
 * here on purpose.
 *
 * The package script behind each command is fixed too. What the script files do
 * is outside this contract.
 */
import { isDeepStrictEqual } from "node:util";

import matter from "gray-matter";

import { buildCoreRuns } from "./gate-registry";

export const CANONICAL_CI_WORKFLOW = ".github/workflows/ci.yml";
export const RETIRED_CLAIMS_WORKFLOW = ".github/workflows/claims-docs.yml";

/** The branch ruleset requires a check with exactly this name. */
export const AGGREGATE_JOB = "verify";

const SHARDED_TESTS = "npm test -- --test-shard=${{ matrix.shard }}";

/** Checks: each script keeps this definition, and its command runs in exactly one job. */
const REQUIRED_CHECKS: readonly { script: string; runs: string; command?: string }[] = [
  { script: "validate:secrets", runs: "tsx scripts/scan-secrets.ts" },
  { script: "validate:ci-gates", runs: "tsx scripts/run-gates.ts ci" },
  { script: "validate:ci-workflow", runs: "tsx scripts/validate-ci-workflow.ts" },
  { script: "validate:deps", runs: "npm audit --audit-level=critical --omit=dev" },
  { script: "validate:lint", runs: "tsx scripts/validate-lint.ts" },
  // Route types are generated first, so this covers everything the type pass
  // inside `next build` covers; the CI build skips that pass.
  { script: "typecheck", runs: "next typegen && tsc --noEmit" },
  {
    script: "test",
    runs: "node --import tsx scripts/run-unit-tests.ts",
    command: SHARDED_TESTS,
  },
  // Needs the pages `next build` wrote; see BUILD_OUTPUT_COMMAND.
  { script: "validate:payload-budgets", runs: "tsx scripts/validate-payload-budgets.ts" },
  {
    script: "test:e2e:smoke",
    runs: "playwright test e2e/harness.selftest.spec.ts e2e/ci-smoke.spec.ts --workers=1 --retries=0",
  },
  {
    script: "test:e2e:route-auth",
    runs: "playwright test e2e/qa-005-route-authorization.spec.ts --workers=1 --retries=0",
  },
  {
    script: "test:e2e:a11y",
    runs: "playwright test e2e/shell-accessibility.spec.ts e2e/qa-012-accessibility.spec.ts e2e/qa-012-keyboard.spec.ts e2e/exp-034-forms-keyboard.spec.ts",
  },
  {
    script: "test:e2e:design-system",
    runs: "playwright test e2e/design-system.spec.ts e2e/components.spec.ts e2e/page-patterns.spec.ts e2e/chart-kit.spec.ts e2e/source-card.spec.ts",
  },
  {
    script: "test:e2e:performance",
    runs: "playwright test e2e/qa-014-performance.spec.ts --workers=1 --retries=0",
  },
  {
    script: "test:e2e:navigation-assets",
    runs: "playwright test e2e/exp-017-navigation-asset-budget.spec.ts --workers=1 --retries=0",
  },
  {
    script: "test:e2e:browser-support",
    runs: "playwright test e2e/qa-016-browser-degradation.spec.ts --workers=1 --retries=0",
  },
  {
    script: "test:e2e:readers",
    runs: "playwright test --project=chromium e2e/atl-018-data-states.spec.ts e2e/blog-metadata.spec.ts e2e/cite-access-date.spec.ts e2e/exp-014-explore-concepts.spec.ts e2e/exp-015-explore-dropdown.spec.ts e2e/exp-021-contrast.spec.ts e2e/exp-022-reduced-motion.spec.ts e2e/exp-024-stacking.spec.ts e2e/exp-027-visualization-equivalents.spec.ts e2e/exp-030-retired-embed.spec.ts e2e/exp-035-provenance-controls.spec.ts e2e/exp-038-copy-and-disclosure.spec.ts e2e/header-on-scroll.spec.ts e2e/layout-system.spec.ts e2e/plt-028-disputes-server-pagination.spec.ts e2e/plt-028-server-pagination.spec.ts e2e/politics-pages.spec.ts e2e/qa-010-reader-journeys-access.spec.ts e2e/qa-010-reader-journeys-content.spec.ts e2e/reading-pages.spec.ts e2e/responsive-matrix.spec.ts",
  },
];

export const REQUIRED_CI_COMMANDS: readonly string[] = REQUIRED_CHECKS.map(
  ({ script, command }) => command ?? `npm run ${script}`,
);

/** Scripts CI reaches indirectly: chained checks, the server the browser suites start, and the build entry points. */
const SUPPORTING_SCRIPTS: readonly { script: string; runs: string }[] = [
  { script: "start", runs: "next start" },
  { script: "build", runs: "npm run build:core" },
  { script: "build:ci", runs: "npm run --ignore-scripts build" },
];

const INSTALL = "npm ci";
const PRODUCTION_BUILD = "npm exec -- next build";
const BROWSER_SUITE = /^npm run test:e2e:/;
const BUILD_OUTPUT_COMMAND = "npm run validate:payload-budgets";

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

const NPM_CACHE = {
  path: "~/.npm",
  key: "npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
};
const REPORT_UPLOAD = { "if-no-files-found": "ignore", "retention-days": 7 };

/**
 * Official actions and the complete inputs each may receive. Checkout never
 * leaves a token behind or fetches another ref, a restored cache cannot
 * overwrite source, and an upload holds only a report folder.
 */
const ACTION_INPUTS: Readonly<Record<string, readonly YamlMap[]>> = {
  "actions/checkout": [
    { "persist-credentials": false },
    {
      "persist-credentials": false,
      "sparse-checkout-cone-mode": false,
      "sparse-checkout": IMAGE_FREE_CHECKOUT,
    },
  ],
  "actions/setup-node": [{ "node-version": 22, "package-manager-cache": false }],
  "actions/cache/restore": [NPM_CACHE],
  "actions/cache/save": [NPM_CACHE],
  "actions/upload-artifact": [
    { name: "unit-tests-${{ strategy.job-index }}", path: "output/unit-tests", ...REPORT_UPLOAD },
    { name: "${{ github.job }}-report", path: "output/playwright", ...REPORT_UPLOAD },
  ],
};

const WORKFLOW_KEYS = ["name", "on", "permissions", "concurrency", "jobs"];
const JOB_KEYS = ["runs-on", "timeout-minutes", "strategy", "steps"];
const AGGREGATE_JOB_KEYS = ["if", "needs", "runs-on", "timeout-minutes", "steps"];
const STEP_KEYS = ["id", "name", "if", "uses", "with", "env", "run", "timeout-minutes"];
const MAX_JOB_MINUTES = 30;

type YamlMap = Record<string, unknown>;
type Step = {
  name?: unknown;
  if?: unknown;
  uses?: unknown;
  run?: unknown;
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

/** Every key and value that is text, as GitHub sees it once YAML is parsed. */
function textIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textIn);
  return isMap(value) ? Object.entries(value).flatMap(([key, item]) => [key, ...textIn(item)]) : [];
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
  if (step.run !== undefined && typeof step.run !== "string") fail("run must be text");

  const uses = String(step.uses ?? "");
  const [action] = uses.split("@");
  if (step.if !== undefined && step.if !== STEP_CONDITIONS[action]) {
    fail(`condition ${step.if} is not allowed here`);
  }
  if (step.uses === undefined) return errors;

  if (!/^[^@]+@[0-9a-f]{40}$/.test(uses)) {
    fail(`action must be pinned to a commit hash: ${uses}`);
  }
  if (!Object.hasOwn(ACTION_INPUTS, action)) {
    fail(`${action} is not a registered official action`);
    return errors;
  }
  if (!ACTION_INPUTS[action].some((inputs) => isDeepStrictEqual(step.with, inputs))) {
    fail(`inputs are not registered for ${action}: ${JSON.stringify(step.with)}`);
  }
  if (STEP_CONDITIONS[action] !== undefined && step.if === undefined) {
    fail(`${action} must keep its condition`);
  }
  return errors;
}

/**
 * The version comment is what Dependabot updates and what a reviewer reads. A
 * step reused through an alias is one object here and one line in the file.
 */
function versionCommentErrors(source: string, jobs: readonly [string, Job][]): string[] {
  const actionSteps = new Set(
    jobs.flatMap(([, job]) => job.steps.filter((step) => step.uses !== undefined)),
  );
  const used = [...actionSteps].map((step) => String(step.uses));
  const annotated = [...source.matchAll(/^ +(?:- )?uses: (\S+) # v\d+\.\d+\.\d+$/gm)].map(
    ([, uses]) => uses,
  );
  const count = (list: readonly string[], uses: string) =>
    list.filter((item) => item === uses).length;
  return [...new Set(used)]
    .filter((uses) => count(used, uses) !== count(annotated, uses))
    .map((uses) => `each step needs exactly one "uses: action@hash # vX.Y.Z" line: ${uses}`);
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

function isBrowserSuite(step: Step): boolean {
  return typeof step.run === "string" && BROWSER_SUITE.test(step.run);
}

function checkJobErrors(job: Job): string[] {
  const errors = unknownKeys(job, JOB_KEYS).map((key) => `job key ${key} is not allowed`);
  errors.push(...strategyErrors(job));

  const commands = commandsOf(job);
  for (const command of commands) {
    const known =
      SETUP_COMMANDS.includes(command) ||
      REQUIRED_CI_COMMANDS.includes(command);
    if (!known) errors.push(`command is not registered: ${command}`);
  }
  if (commands[0] !== INSTALL) errors.push(`the first command must be ${INSTALL}`);

  for (const step of job.steps) {
    if (step.with?.["sparse-checkout"] === undefined) continue;
    for (const command of commands) {
      if (!IMAGE_FREE_COMMANDS.includes(command)) {
        errors.push(`needs the full checkout: ${command}`);
      }
    }
  }

  const build = job.steps.findIndex((step) => step.run === PRODUCTION_BUILD);
  const sizeCheck = job.steps.findIndex((step) => step.run === BUILD_OUTPUT_COMMAND);
  if (sizeCheck >= 0 && (build < 0 || build > sizeCheck)) {
    errors.push("the page-size check needs a production build earlier in the same job");
  }
  const firstSuite = job.steps.findIndex(isBrowserSuite);
  if (firstSuite >= 0) {
    if (build < 0 || build > firstSuite) {
      errors.push("browser suites need a production build earlier in the same job");
    }
    for (const step of job.steps) {
      if (isBrowserSuite(step) && step.env?.E2E_WEBSERVER_CMD === undefined) {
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

  const text = textIn(workflow);
  for (const value of text) {
    const unregistered = [...ALLOWED_EXPRESSIONS]
      .reduce((rest, expression) => rest.replaceAll(expression, ""), value)
      .match(/\$\{\{[\s\S]*/);
    if (unregistered) errors.push(`expression is not registered: ${unregistered[0]}`);
  }
  // The file itself is searched as well, so a comment cannot carry either one.
  const everywhere = [normalized, ...text].join("\n");
  if (/\bsecrets\s*[.[]/i.test(everywhere)) {
    errors.push("secrets are forbidden; the workflow must be safe to run for a fork");
  }
  if (/\bDATABASE_URL\b/.test(everywhere)) {
    errors.push("DATABASE_URL is forbidden in the credential-free workflow");
  }

  const jobs = jobsOf(workflow);
  errors.push(...versionCommentErrors(normalized, jobs));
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
  for (const { script, runs } of [...REQUIRED_CHECKS, ...SUPPORTING_SCRIPTS]) {
    if (scripts[script] !== runs) errors.push(`script ${script} must equal: ${runs}`);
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
