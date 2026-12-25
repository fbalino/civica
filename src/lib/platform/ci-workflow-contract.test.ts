import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { CLAIMS_DOCS_GATE_MANIFEST } from "../ci/claims-docs-gate";
import {
  CANONICAL_CI_WORKFLOW,
  REQUIRED_CI_COMMANDS,
  RETIRED_CLAIMS_WORKFLOW,
  aggregateCommand,
  ciScriptGraphErrors,
  ciTransitiveGateErrors,
  ciWorkflowCommandListing,
  ciWorkflowErrors,
} from "./ci-workflow-contract";

const workflow = readFileSync(CANONICAL_CI_WORKFLOW, "utf8");
const packageScripts = (
  JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }
).scripts;

/** The checked workflow with one edit, which must apply. */
function edited(from: string | RegExp, to: string): string {
  const seeded = workflow.replace(from, to);
  assert.notEqual(seeded, workflow, `fixture source not found: ${from}`);
  return seeded;
}

/** Each case must be rejected, and for the stated reason. */
function assertRejected(cases: readonly [label: string, source: string, reason: RegExp][]): void {
  for (const [label, source, reason] of cases) {
    const errors = ciWorkflowErrors(source);
    assert.ok(
      errors.some((error) => reason.test(error)),
      `${label} was not rejected for ${reason}; errors: ${JSON.stringify(errors)}`,
    );
  }
}

const EXTRA_JOB = `  extra:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - *checkout
      - *node
      - *install

`;
const VERIFY = "  # Without always(), a failed job";
const TYPECHECK_STEP = "      - name: Type-check source and generated route types\n";

test("the checked workflow meets the contract and runs every required check once", () => {
  assert.deepEqual(ciWorkflowErrors(workflow), []);
  assert.deepEqual(
    ciWorkflowCommandListing(workflow).map(({ command }) => command),
    REQUIRED_CI_COMMANDS,
  );
});

test("the retired duplicate claims workflow remains absent", () => {
  assert.equal(existsSync(RETIRED_CLAIMS_WORKFLOW), false);
});

test("dropping, repeating, or neutralising a required check is rejected", () => {
  for (const command of REQUIRED_CI_COMMANDS) {
    assertRejected([
      [`missing ${command}`, edited(`run: ${command}\n`, "run: npm ci\n"), /must run exactly once/],
      [`${command} || true`, edited(`run: ${command}\n`, `run: ${command} || true\n`), /not registered/],
    ]);
  }
  assertRejected([
    [
      "a check that runs in two jobs",
      edited("run: npm run validate:secrets", "run: npm run validate:lint"),
      /runs 2 times: npm run validate:lint/,
    ],
    [
      "a multi-line script",
      edited("run: npm run typecheck", "run: |\n          npm run typecheck\n          true"),
      /command is not registered/,
    ],
    [
      "another shell",
      edited(TYPECHECK_STEP, `${TYPECHECK_STEP}        shell: bash {0} || true\n`),
      /step key shell/,
    ],
    [
      "continue-on-error on a step",
      edited(TYPECHECK_STEP, `${TYPECHECK_STEP}        continue-on-error: true\n`),
      /step key continue-on-error/,
    ],
    [
      "continue-on-error on a job",
      edited("  static:\n", "  static:\n    continue-on-error: true\n"),
      /job key continue-on-error/,
    ],
    ["a check before npm ci", edited(/      - \*install\n(?=      - name: Validate CI)/, ""), /first command must be npm ci/],
  ]);
});

test("a check cannot be skipped by a condition", () => {
  assertRejected([
    ["a job condition", edited("  static:\n", "  static:\n    if: ${{ always() }}\n"), /job static: job key if/],
    [
      "a step condition",
      edited(TYPECHECK_STEP, `${TYPECHECK_STEP}        if: \${{ failure() }}\n`),
      /condition .* is not allowed here/,
    ],
    [
      "an unregistered condition on an upload",
      edited("if: ${{ failure() }}", "if: ${{ github.actor == 'x' }}"),
      /expression is not registered/,
    ],
    [
      "a cache saved from pull requests",
      edited(/        if: \$\{\{ github\.ref == .*\n/, ""),
      /must keep its condition/,
    ],
  ]);
});

test("the unit suite must run every shard", () => {
  assertRejected([
    ["a shard dropped", edited("shard: [1/2, 2/2]", "shard: [1/2]"), /must list every shard/],
    ["a shard repeated", edited("shard: [1/2, 2/2]", "shard: [1/2, 1/2]"), /must list every shard/],
    ["no shards", edited("shard: [1/2, 2/2]", "shard: []"), /must list every shard/],
    [
      "an exclusion",
      edited("shard: [1/2, 2/2]\n", "shard: [1/2, 2/2]\n        exclude: [{ shard: 2/2 }]\n"),
      /must list every shard/,
    ],
    ["no matrix", edited(/    strategy:\n(?: {6,}.*\n)+(?=    steps)/, ""), /need a shard matrix/],
  ]);
  const three = workflow.replace("shard: [1/2, 2/2]", "shard: [1/3, 2/3, 3/3]");
  assert.deepEqual(ciWorkflowErrors(three), []);
});

test("verify must wait for every job and always run", () => {
  assertRejected([
    ["a job left out of needs", edited("needs: [gates, static, ", "needs: [gates, "), /needs must list every other job/],
    ["a new job nobody waits for", edited(VERIFY, EXTRA_JOB + VERIFY), /needs must list every other job/],
    ["verify without always()", edited("    if: ${{ always() }}\n", ""), /must run with always\(\)/],
    ["verify skipped on cancel", edited("${{ always() }}", "${{ !cancelled() }}"), /must run with always\(\)/],
    ["one result fewer", edited('"success success ', '"success '), /every job result to be success/],
    [
      "skipped accepted",
      edited('test "$JOB_RESULTS" = "success', 'test "$JOB_RESULTS" != "failure'),
      /every job result to be success/,
    ],
    ["verify renamed", edited("  verify:\n", "  verified:\n"), /required job verify is missing/],
    ["verify given another display name", edited("  verify:\n", "  verify:\n    name: ok\n"), /job verify: job key name/],
  ]);

  const extended = workflow
    .replace(VERIFY, EXTRA_JOB + VERIFY)
    .replace("browser-support]", "browser-support, extra]")
    .replace('= "success ', '= "success success ');
  assert.deepEqual(ciWorkflowErrors(extended), []);
});

test("the verify command passes only when every job succeeded", () => {
  const run = (results: string) =>
    spawnSync("bash", ["-e", "-c", aggregateCommand(3)], {
      env: { ...process.env, JOB_RESULTS: results },
    }).status;

  assert.equal(run("success success success"), 0);
  for (const results of [
    "success failure success",
    "success cancelled success",
    "skipped success success",
    "success success",
    "success success success success",
    "",
  ]) {
    assert.notEqual(run(results), 0, `accepted "${results}"`);
  }
});

test("triggers, permissions, and secrets stay fork-safe", () => {
  const jobEnv = (line: string) => edited("  static:\n", `  static:\n    env:\n      ${line}\n`);
  // YAML turns \x24 into "$" before GitHub evaluates the expression.
  const escapedSecret = '"\\x24{{ secrets.ADMIN_TOKEN }}"';
  assertRejected([
    ["pull_request removed", edited("  pull_request:\n", ""), /triggers must be/],
    ["pull_request_target", edited("  pull_request:\n", "  pull_request_target:\n"), /triggers must be/],
    ["a path filter", edited("  pull_request:\n", "  pull_request:\n    paths: [src/**]\n"), /triggers must be/],
    ["contents: write", edited("  contents: read", "  contents: write"), /permissions must be/],
    ["an extra permission", edited("  contents: read", "  contents: read\n  id-token: write"), /permissions must be/],
    ["job permissions", edited("  static:\n", "  static:\n    permissions: write-all\n"), /job key permissions/],
    ["a secret", jobEnv("TOKEN: ${{ secrets.ADMIN_TOKEN }}"), /expression is not registered/],
    ["a secret, whatever carries it", jobEnv("TOKEN: ${{ secrets.ADMIN_TOKEN }}"), /secrets are forbidden/],
    [
      "an escaped secret in a step name",
      edited("name: Type-check source and generated route types", `name: ${escapedSecret}`),
      /expression is not registered: \$\{\{ secrets\.ADMIN_TOKEN/,
    ],
    [
      "an escaped secret in an artifact name",
      edited("name: ${{ github.job }}-report", `name: ${escapedSecret}`),
      /expression is not registered: \$\{\{ secrets\.ADMIN_TOKEN/,
    ],
    [
      "a fully escaped secret",
      edited("name: Lint owned source", 'name: "\\x24{{ \\x73ecrets[\'ADMIN_TOKEN\'] }}"'),
      /secrets are forbidden/,
    ],
    [
      "an expression in a key",
      edited("ONNXRUNTIME_NODE_INSTALL: skip", '"\\x24{{ github.token }}": skip'),
      /expression is not registered: \$\{\{ github\.token/,
    ],
    [
      "an expression hiding its end in a string",
      edited("name: Lint owned source", "name: ${{ format('}}', github.token) }}"),
      /expression is not registered/,
    ],
    ["the job token", jobEnv("TOKEN: ${{ github.token }}"), /expression is not registered/],
    [
      "pull-request text in a command",
      edited("run: npm run typecheck", 'run: echo "${{ github.event.pull_request.title }}"'),
      /expression is not registered/,
    ],
    ["DATABASE_URL", jobEnv("DATABASE_URL: postgresql://127.0.0.1:1/invalid"), /DATABASE_URL is forbidden/],
    [
      "an unregistered step variable",
      edited("ONNXRUNTIME_NODE_INSTALL: skip", "NODE_OPTIONS: --test-name-pattern=x"),
      /environment value NODE_OPTIONS/,
    ],
    ["a service container", edited("  static:\n", "  static:\n    services: { db: { image: postgres } }\n"), /job key services/],
    ["a self-hosted runner", edited("runs-on: ubuntu-latest", "runs-on: self-hosted"), /GitHub-hosted/],
    ["merges cancelling each other", edited(/group: civica-ci-.*\n/, "group: civica-ci-${{ github.job }}\n"), /never cancel a main run/],
    ["no job timeout", edited("    timeout-minutes: 10\n", ""), /timeout-minutes must be between/],
  ]);
});

test("actions are official and pinned to a commit, whatever the version", () => {
  const checkout = /actions\/checkout@[0-9a-f]{40} # v[\d.]+/;
  const pinned = (action: string) => `${action}@${"a".repeat(40)} # v1.2.3`;
  const usesCheckout = new RegExp(`uses: ${checkout.source}`);
  const hash = /pinned to a commit hash/;
  const comment = /exactly one "uses: action@hash # vX\.Y\.Z" line/;
  assertRejected([
    ["a moving tag", edited(checkout, "actions/checkout@v7"), hash],
    ["a quoted key", edited(usesCheckout, '"uses": actions/checkout@main'), hash],
    ["a space before the colon", edited(usesCheckout, "uses : actions/checkout@main"), hash],
    [
      "a pin that is only in the comment",
      edited(usesCheckout, `uses: actions/checkout@main # uses: ${pinned("actions/checkout")}`),
      hash,
    ],
    ["a value that is not text", edited(usesCheckout, "uses: 7"), hash],
    ["no version comment", edited(checkout, `actions/checkout@${"a".repeat(40)}`), comment],
    [
      "a pinned action written another way",
      edited(usesCheckout, `"uses": ${pinned("actions/checkout")}`),
      comment,
    ],
    ["a third-party action", edited(checkout, pinned("someone/checkout")), /not a registered official action/],
    ["an unregistered official action", edited(checkout, pinned("actions/github-script")), /not a registered official action/],
    ["a flow-style action", edited(TYPECHECK_STEP, `      - { uses: evil/action@main }\n${TYPECHECK_STEP}`), hash],
  ]);
  assert.deepEqual(ciWorkflowErrors(workflow.replaceAll(new RegExp(checkout, "g"), pinned("actions/checkout"))), []);
});

test("actions receive only the inputs the contract lists, values included", () => {
  const inputs = (action: string) => new RegExp(`inputs are not registered for actions/${action}`);
  assertRejected([
    ["another ref", edited("persist-credentials: false\n", "persist-credentials: false\n          ref: main\n"), inputs("checkout")],
    ["a token left behind", edited("persist-credentials: false", "persist-credentials: true"), inputs("checkout")],
    ["another Node version", edited("node-version: 22", "node-version: 20"), inputs("setup-node")],
    ["a cache restored over the source", edited("path: ~/.npm", "path: src"), inputs("cache/restore")],
    ["a cache key shared by every lockfile", edited("-${{ hashFiles('package-lock.json') }}", ""), inputs("cache/restore")],
    ["the whole checkout uploaded", edited("path: output/unit-tests", "path: ."), inputs("upload-artifact")],
    ["no inputs", edited("        with:\n          persist-credentials: false\n", ""), inputs("checkout")],
  ]);
});

test("a partial checkout cannot hide files from a check that reads them", () => {
  const sparse = /sparse-checkout-cone-mode: false\n {10}sparse-checkout: \|\n(?: {12}.*\n)+/.exec(workflow)?.[0] ?? "";
  assertRejected([
    ["source left out", edited("            !*.webp\n", "            !*.webp\n            !/src/lib/\n"), /inputs are not registered for actions\/checkout/],
    [
      "gates without artwork",
      edited("persist-credentials: false\n", `persist-credentials: false\n          ${sparse}`),
      /job gates: needs the full checkout: npm run validate:ci-gates/,
    ],
  ]);
});

test("browser suites run against the build of their own job", () => {
  assertRejected([
    ["no build", edited(/      - \*build\n/, ""), /job browser-support: browser suites need a production build/],
    [
      "no server command",
      edited("        env:\n          E2E_WEBSERVER_CMD: npm run start\n", ""),
      /must start the server this job built/,
    ],
  ]);
});

test("page sizes are checked after the pages exist", () => {
  const step =
    "      - name: Check prerendered page sizes\n        run: npm run validate:payload-budgets\n";
  const installChromium = "      - name: Install Chromium\n";
  assertRejected([
    [
      "before the build",
      edited(step, "").replace(installChromium, step + installChromium),
      /job browser: the page-size check needs a production build/,
    ],
  ]);
});

test("a file that is not one YAML document is rejected", () => {
  assertRejected([
    ["broken YAML", `${workflow}\n  : [`, /not a single valid YAML document/],
    ["a second document", `${workflow}\n---\njobs: {}\n`, /not a single valid YAML document/],
    ["empty", "", /not a single valid YAML document/],
  ]);
});

test("every script CI starts by name must keep its registered definition", () => {
  assert.deepEqual(ciScriptGraphErrors(packageScripts), []);
  assert.deepEqual(ciTransitiveGateErrors(CLAIMS_DOCS_GATE_MANIFEST.checks), []);
  const direct = REQUIRED_CI_COMMANDS.map((command) =>
    command.replace(/^npm (?:run )?/, "").replace(/ -- .*$/, ""),
  );
  for (const script of [...direct, "start"]) {
    assert.ok(packageScripts[script], `unknown script ${script}`);
    assert.deepEqual(
      ciScriptGraphErrors({ ...packageScripts, [script]: "true" }).filter((error) =>
        error.startsWith(`script ${script} must equal`),
      ).length,
      1,
      script,
    );
  }
  for (const tampered of [
    { test: "node --test src/a.test.ts" },
    { typecheck: "tsc --noEmit" },
    { "build:ci": "DATABASE_URL=x npm run build" },
    { "build:core": "next build" },
    { "build:core": `${packageScripts["build:core"]} && npm run validate:party-identity:live` },
    { "validate:build-gates": "true" },
    { "validate:ci-gates": "tsx scripts/run-gates.ts preview" },
    { "prebuild:ci": "" },
  ]) {
    assert.notDeepEqual(
      ciScriptGraphErrors({ ...packageScripts, ...tampered }),
      [],
      JSON.stringify(tampered),
    );
  }
});
