import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { CLAIMS_DOCS_GATE_MANIFEST } from "../ci/claims-docs-gate";
import { GATE_SETS, buildCoreRuns } from "./gate-registry";

const scripts = (
  JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }
).scripts;

test("every gate is a real package script and runs once per set", () => {
  for (const [name, { gates }] of Object.entries(GATE_SETS)) {
    assert.ok(gates.length > 0, `${name} is empty`);
    assert.equal(new Set(gates).size, gates.length, `${name} repeats a gate`);
    for (const gate of gates) {
      const script = gate.split(" ")[0];
      assert.ok(scripts[script], `${name}: package.json has no script ${script}`);
    }
  }
});

test("the build and claims sets never reach a live or writing command", () => {
  for (const name of ["build", "claims"] as const) {
    for (const gate of GATE_SETS[name].gates) {
      assert.match(gate, /^validate:[a-z0-9:-]+$/, gate);
      assert.doesNotMatch(gate, /:live$/, gate);
    }
  }
});

test("the build set covers the whole claims manifest", () => {
  for (const check of CLAIMS_DOCS_GATE_MANIFEST.checks) {
    assert.ok(GATE_SETS.build.gates.includes(check.npmScript), check.npmScript);
  }
});

test("the ci set is prebuild:ci plus the whole build set", () => {
  const prebuild = scripts["prebuild:ci"]
    .split(" && ")
    .map((command) => command.replace(/^npm run /, ""));
  assert.deepEqual(GATE_SETS.ci.gates, [...prebuild, ...GATE_SETS.build.gates]);
  assert.equal(GATE_SETS.ci.claims, GATE_SETS.build.claims);
});

test("build:core runs the build set, then next build and the page-size check", () => {
  assert.equal(buildCoreRuns(scripts, "validate:release-consistency"), true);
  assert.equal(buildCoreRuns(scripts, "validate:not-a-gate"), false);
  for (const tampered of [
    { "build:core": "next build" },
    { "build:core": "npm run validate:build-gates || next build" },
    { "build:core": "npm run validate:build-gates && next build" },
    { "validate:build-gates": "tsx scripts/run-gates.ts preview" },
  ]) {
    assert.equal(
      buildCoreRuns({ ...scripts, ...tampered }, "validate:release-consistency"),
      false,
    );
  }
});
