import assert from "node:assert/strict";
import test from "node:test";

import {
  NEEDS_ACCESS,
  expandScriptLeaves,
  isCoveredByUnitTests,
  planValidators,
  planWeeklyValidatorRuns,
  sortValidators,
  sortWeeklyValidatorRuns,
} from "./validator-plan";

test("a validator is a gate, a weekly check, or named with what it needs", () => {
  assert.deepEqual(
    sortValidators(
      {
        prebuild: "npm run validate:env -- --context=build",
        build: "npm run validate:chained && next build",
        "validate:chained": "npm run --silent validate:child && tsx a.ts",
        "validate:child": "tsx b.ts",
        "validate:env": "tsx c.ts",
        "validate:env:live": "tsx c.ts --live",
        "validate:in-workflow": "tsx d.ts",
        "validate:forgotten": "tsx e.ts",
        "validate:research": "tsx f.ts",
        "generate:other": "tsx g.ts",
      },
      "run: npm run validate:in-workflow",
      { "validate:research": "the research inputs" },
    ),
    {
      gates: ["validate:chained", "validate:child", "validate:env", "validate:in-workflow"],
      scheduled: ["validate:forgotten"],
      needsAccess: [
        { name: "validate:env:live", needs: "a database URL" },
        { name: "validate:research", needs: "the research inputs" },
      ],
    },
  );
});

test("the exceptions name commands that exist and that no gate already runs", () => {
  const listed = planValidators(process.cwd()).needsAccess.map(({ name }) => name);
  assert.deepEqual(
    Object.keys(NEEDS_ACCESS).filter((name) => !listed.includes(name)),
    [],
  );
});

test("sortWeeklyValidatorRuns runs each distinct non-gate non-test leaf once and keeps chains ordered", () => {
  const scripts = {
    build: "npm run validate:gate-alias && next build",
    "validate:gate-alias": "tsx scripts/in-gate.ts",
    "validate:dup-of-gate": "tsx scripts/in-gate.ts",
    "validate:prep": "tsx scripts/prep.ts",
    "validate:combo":
      "node --import tsx --test src/a.test.ts scripts/b.test.ts && npm run validate:prep && tsx scripts/check.ts",
    "validate:wrapper": "npm run validate:combo",
    "validate:external-test": "node --import tsx --test tests/other.test.ts",
  };
  const plan = sortValidators(scripts, "");
  assert.deepEqual(expandScriptLeaves(scripts, "validate:wrapper"), [
    "node --import tsx --test src/a.test.ts scripts/b.test.ts",
    "tsx scripts/prep.ts",
    "tsx scripts/check.ts",
  ]);
  assert.equal(isCoveredByUnitTests("node --import tsx --test src/a.test.ts scripts/b.test.ts"), true);
  assert.equal(isCoveredByUnitTests("node --import tsx --test tests/other.test.ts"), false);

  const weekly = sortWeeklyValidatorRuns(scripts, plan);
  assert.deepEqual(weekly.runs, [
    { name: "validate:prep", commands: ["tsx scripts/prep.ts", "tsx scripts/check.ts"] },
    { name: "validate:external-test", commands: ["node --import tsx --test tests/other.test.ts"] },
  ]);
  assert.equal(weekly.uniqueCommands, 3);
  assert.equal(weekly.skippedGateCommands, 1);
  assert.equal(weekly.skippedTestCommands, 2);
  assert.equal(weekly.skippedDuplicateCommands, 3);
});

test("no distinct non-gate non-test leaf in package.json is dropped by weekly deduplication", () => {
  const { plan, weekly } = planWeeklyValidatorRuns(process.cwd());
  const executed = weekly.runs.flatMap((run) => run.commands);
  assert.equal(executed.length, new Set(executed).size);
  assert.equal(executed.length, weekly.uniqueCommands);
  assert.ok(plan.scheduled.length > weekly.runs.length);
  assert.equal(weekly.skippedGateCommands, 2);
});
