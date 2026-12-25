import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

/** Runs real test files through the reporter, the way `npm test` does in CI. */
function report(files: Record<string, string>) {
  const directory = mkdtempSync(join(tmpdir(), "civica-reporter-"));
  try {
    for (const [name, source] of Object.entries(files)) {
      writeFileSync(join(directory, name), source);
    }
    const summaryPath = join(directory, "summary.md");
    writeFileSync(summaryPath, "");
    const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_STEP_SUMMARY: summaryPath };
    // Set by the outer runner; it would make the inner run skip its files.
    delete env.NODE_TEST_CONTEXT;
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--test",
        `--test-reporter=${resolve("scripts/unit-test-reporter.ts")}`,
        ...Object.keys(files).map((name) => join(directory, name)),
      ],
      { encoding: "utf8", env },
    );
    return { status: run.status, output: run.stdout, summary: readFileSync(summaryPath, "utf8") };
  } finally {
    rmSync(directory, { recursive: true });
  }
}

const PRELUDE = 'import test from "node:test"; import assert from "node:assert/strict";\n';

test("a failure is printed with its reason and listed in the job summary", () => {
  const { status, output, summary } = report({
    "a.test.ts": `${PRELUDE}
      test("quiet success", () => {});
      test("group", async (t) => { await t.test("adds up", () => assert.equal(1 + 1, 3)); });
      test("later", { skip: true }, () => {});`,
  });
  assert.equal(status, 1);
  assert.match(output, /FAIL adds up\n {2}.*a\.test\.ts\n/);
  assert.match(output, /2 !== 3/);
  assert.match(output, /a\.test\.ts:4:/);
  assert.match(output, /1 passed, 1 failed, 1 skipped in 1 files\./);
  assert.doesNotMatch(output, /quiet success/);
  assert.match(summary, /1 failed unit tests\n\n- adds up/);
});

test("a file that crashes before its first test is a failure", () => {
  const { status, output } = report({ "b.test.ts": 'throw new Error("boom at import");' });
  assert.equal(status, 1);
  assert.match(output, /FAIL .*b\.test\.ts/);
  assert.match(output, /1 failed/);
});

test("a passing run exits 0 and writes no summary", () => {
  const { status, output, summary } = report({ "c.test.ts": `${PRELUDE} test("ok", () => {});` });
  assert.equal(status, 0);
  assert.match(output, /1 passed, 0 failed, 0 skipped/);
  assert.equal(summary, "");
});
