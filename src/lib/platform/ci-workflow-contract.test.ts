import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import { CLAIMS_DOCS_GATE_MANIFEST } from "../ci/claims-docs-gate";
import {
  CANONICAL_CI_WORKFLOW,
  REQUIRED_CI_COMMANDS,
  RETIRED_CLAIMS_WORKFLOW,
  ciScriptGraphErrors,
  ciTransitiveGateErrors,
  ciWorkflowCommandListing,
  ciWorkflowErrors,
} from "./ci-workflow-contract";

const workflow = readFileSync(CANONICAL_CI_WORKFLOW, "utf8");
const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts: Record<string, string>;
};

function replaceOnce(source: string, from: string, to: string): string {
  assert.ok(source.includes(from), `fixture source not found: ${from}`);
  const seeded = source.replace(from, to);
  assert.notEqual(seeded, source);
  return seeded;
}

function assertRejected(label: string, seeded: string): void {
  const errors = ciWorkflowErrors(seeded);
  assert.ok(errors.length > 0, `${label} unexpectedly passed`);
}

test("the checked workflow satisfies all semantic security and gate invariants", () => {
  assert.deepEqual(ciWorkflowErrors(workflow), []);
  assert.deepEqual(ciWorkflowCommandListing(workflow), REQUIRED_CI_COMMANDS);
});

test("the retired duplicate claims workflow remains absent", () => {
  assert.equal(existsSync(RETIRED_CLAIMS_WORKFLOW), false);
});

test("the package graph keeps credential-free build:core and claims gates", () => {
  assert.deepEqual(ciScriptGraphErrors(packageJson.scripts), []);
  assert.deepEqual(ciTransitiveGateErrors(CLAIMS_DOCS_GATE_MANIFEST.checks), []);
});

test("removing any required CI command fails closed", () => {
  for (const command of REQUIRED_CI_COMMANDS) {
    assertRejected(
      `missing ${command}`,
      replaceOnce(workflow, `        run: ${command}`, "        run: node --version"),
    );
  }
});

test("trigger, secret, and fork-safety bypasses fail closed", () => {
  const fixtures = [
    ["pull_request removed", replaceOnce(workflow, "  pull_request:\n", "")],
    ["pull_request_target", replaceOnce(workflow, "  pull_request:", "  pull_request_target:")],
    ["contents write", replaceOnce(workflow, "  contents: read", "  contents: write")],
    [
      "secret expression",
      replaceOnce(
        workflow,
        "    timeout-minutes: 45\n",
        "    timeout-minutes: 45\n    env:\n      TOKEN: ${{ secrets.ADMIN_TOKEN }}\n",
      ),
    ],
    [
      "DATABASE_URL env",
      replaceOnce(
        workflow,
        "    timeout-minutes: 45\n",
        "    timeout-minutes: 45\n    env:\n      DATABASE_URL: postgresql://invalid:invalid@127.0.0.1:1/invalid\n",
      ),
    ],
    ["continue-on-error", replaceOnce(workflow, "      - name: Type-check\n", "      - name: Type-check\n        continue-on-error: true\n")],
    ["shell || true", replaceOnce(workflow, "        run: npm run typecheck", "        run: npm run typecheck || true")],
  ] as const;

  for (const [label, seeded] of fixtures) assertRejected(label, seeded);
});

test("script graph rejects credential or live-DB leaks in build:core", () => {
  assert.ok(ciScriptGraphErrors({ ...packageJson.scripts, "build:ci": "DATABASE_URL=x npm run build" }).length > 0);
  assert.ok(
    ciScriptGraphErrors({
      ...packageJson.scripts,
      "build:core": `${packageJson.scripts["build:core"]} && npm run validate:party-identity:live`,
    }).length > 0,
  );
  assert.ok(
    ciScriptGraphErrors({
      ...packageJson.scripts,
      "build:core": packageJson.scripts["build:core"].replace("npm run validate:claims-docs && ", ""),
    }).length > 0,
  );
});
