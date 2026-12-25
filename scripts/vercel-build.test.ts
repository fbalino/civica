import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { GATE_SETS, buildCoreRuns } from "../src/lib/platform/gate-registry";
import {
  FULL_BUILD_TOKEN,
  FULL_STEPS,
  PREVIEW_STEPS,
  planBuild,
} from "./vercel-build";

const packageScripts = (
  JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  }
).scripts;

test("production runs exactly the full build", () => {
  const plan = planBuild({ VERCEL_ENV: "production" });
  assert.equal(plan.mode, "full");
  assert.deepEqual(plan.steps, FULL_STEPS);
  assert.deepEqual(plan.steps, [["npm", "run", "build"]]);
});

test("anything that is not a preview runs the full build", () => {
  for (const VERCEL_ENV of [undefined, "", "development", "staging"]) {
    assert.equal(planBuild({ VERCEL_ENV }).mode, "full");
  }
});

test("a preview runs the reduced path", () => {
  const plan = planBuild({ VERCEL_ENV: "preview", VERCEL_GIT_PULL_REQUEST_ID: "71" });
  assert.equal(plan.mode, "preview");
  assert.deepEqual(plan.steps, PREVIEW_STEPS);
});

test("a preview with no pull request keeps the full build", () => {
  for (const VERCEL_GIT_PULL_REQUEST_ID of [undefined, "", "  "]) {
    const plan = planBuild({ VERCEL_ENV: "preview", VERCEL_GIT_PULL_REQUEST_ID });
    assert.equal(plan.mode, "full");
    assert.deepEqual(plan.steps, FULL_STEPS);
  }
});

test("the full-build token restores the complete chain on a preview", () => {
  const plan = planBuild({
    VERCEL_ENV: "preview",
    VERCEL_GIT_PULL_REQUEST_ID: "71",
    VERCEL_GIT_COMMIT_MESSAGE: `fix: thing ${FULL_BUILD_TOKEN}`,
  });
  assert.equal(plan.mode, "full");
  assert.deepEqual(plan.steps, FULL_STEPS);
});

test("the token has no effect on production planning", () => {
  const plan = planBuild({
    VERCEL_ENV: "production",
    VERCEL_GIT_COMMIT_MESSAGE: "ordinary message",
  });
  assert.deepEqual(plan.steps, FULL_STEPS);
});

test("a preview runs exactly the gates verify cannot cover, then next build and the page-size check", () => {
  assert.deepEqual(PREVIEW_STEPS, [
    ["npm", "run", "validate:preview-gates"],
    ["npm", "exec", "--", "next", "build"],
    ["npm", "run", "validate:payload-budgets"],
  ]);
  assert.equal(packageScripts["validate:preview-gates"], "tsx scripts/run-gates.ts preview");
  assert.deepEqual(GATE_SETS.preview.gates, [
    "validate:env -- --context=build",
    "validate:build-prereqs",
    "validate:jurisdiction-directory",
    "validate:content-templates",
  ]);
});

test("preview-only live-database validators are part of the full build", () => {
  assert.ok(buildCoreRuns(packageScripts, "validate:jurisdiction-directory"));
  assert.ok(buildCoreRuns(packageScripts, "validate:content-templates"));
  assert.ok(packageScripts.prebuild.includes("validate:env"));
});

test("vercel-build delegates to this planner and never mutates a database", () => {
  assert.equal(packageScripts["vercel-build"], "tsx scripts/vercel-build.ts");
  assert.ok(!packageScripts["vercel-build"].includes("db:migrate"));
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    buildCommand?: string;
  };
  assert.equal(vercel.buildCommand, "npm run vercel-build");
});

test("previews keep every prebuild gate", () => {
  const previewGates: readonly string[] = GATE_SETS.preview.gates;
  const prebuildGates = packageScripts["prebuild"]
    .split(" && ")
    .map((command) => command.replace(/^npm run /, ""));
  assert.equal(prebuildGates.length, 2);
  for (const gate of prebuildGates) {
    assert.ok(previewGates.includes(gate), `preview build skips prebuild gate ${gate}`);
  }
});
