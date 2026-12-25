import assert from "node:assert/strict";
import { test } from "node:test";

import { browserSuiteErrors, specTests, waitingTests, type BrowserSuiteInput } from "./browser-suites";

const runs = { path: "e2e/a.spec.ts", text: `test("opens", async ({ page }) => {});` };
const waits = { path: "e2e/b.spec.ts", text: `test("lists", async ({ page }) => { needsRecords(); });` };
const input = (change: Partial<BrowserSuiteInput> = {}): BrowserSuiteInput => ({
  specs: [runs],
  commands: ["npm ci", "npm run test:e2e:a"],
  scripts: { "test:e2e:a": "playwright test e2e/a.spec.ts --workers=1" },
  waiting: {},
  ...change,
});

test("a spec in a step of the workflow passes", () => {
  assert.deepEqual(browserSuiteErrors(input()), []);
});

const REJECTED: [name: string, change: Partial<BrowserSuiteInput>, error: RegExp][] = [
  ["a spec nobody names", { specs: [runs, waits] }, /^e2e\/b\.spec\.ts belongs to no step/],
  // package.json has the script, and the workflow does not run it.
  ["a script the workflow does not run", { commands: ["npm ci"] }, /^e2e\/a\.spec\.ts belongs to no step/],
  ["a spec in two steps", { commands: ["npm run test:e2e:a", "npm run test:e2e:b"], scripts: { "test:e2e:a": "playwright test e2e/a.spec.ts", "test:e2e:b": "playwright test e2e/a.spec.ts" } }, /more than one step/],
  ["a spec that runs and is still listed as waiting", { waiting: { [runs.path]: "Records." } }, /take it off/],
  ["a step that skips every test of a spec", { specs: [{ ...waits, path: runs.path }] }, /every test of it is skipped/],
  ["a step that names a spec that is gone", { specs: [], waiting: {} }, /names e2e\/a\.spec\.ts, which does not exist/],
  ["a waiting spec that is gone", { waiting: { [waits.path]: "Records." } }, /WAITING_SPECS names e2e\/b\.spec\.ts, which does not exist/],
];
for (const [name, change, error] of REJECTED) {
  test(`rejected: ${name}`, () => {
    const errors = browserSuiteErrors(input(change));
    assert.ok(errors.some((message) => error.test(message)), errors.join("\n") || "nothing was reported");
  });
}

test("a waiting spec passes, and each of its tests is listed", () => {
  const specs = [runs, waits];
  const waiting = { [waits.path]: "Records." };
  assert.deepEqual(browserSuiteErrors(input({ specs, waiting })), []);
  assert.deepEqual(waitingTests(specs, waiting), ["e2e/b.spec.ts: lists"]);
});

test("a guard before each test of a group counts for that group alone", () => {
  const text = `
    test("a", async () => {});
    test.describe("group", () => {
      test.beforeEach(() => needsRecords());
      test("b", async () => {});
    });`;
  assert.deepEqual(specTests({ path: "e2e/c.spec.ts", text }).map(({ waits }) => waits), ["never", "always"]);
});

test("a test says whether it waits always, in some cases, or never", () => {
  const text = `
    test.describe("group", () => {
      for (const scenario of SCENARIOS) test(\`\${scenario.name} is readable\`, async () => { needsRecords(scenario.records); });
      test("a", async () => { needsRecords(); });
      test("b", async () => {});
      test.beforeEach(() => {});
    });`;
  assert.deepEqual(specTests({ path: "e2e/c.spec.ts", text }), [
    { title: "${scenario.name} is readable", waits: "sometimes" },
    { title: "a", waits: "always" },
    { title: "b", waits: "never" },
  ]);
});
