/**
 * `npm test`: every unit and integration test in the repository.
 *
 * Extra arguments go to the Node test runner, which only reads options that
 * come before the file patterns; `npm test -- --test-shard=1/2` would
 * otherwise be ignored and run everything.
 *
 * In GitHub Actions the output is failures and a summary only, and the full
 * result of every test goes to a JUnit file that a failed job uploads.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const TEST_FILES = ["src/**/*.test.ts", "scripts/**/*.test.ts"];
const RESULTS_DIRECTORY = "output/unit-tests";

const reporters: string[] = [];
if (process.env.GITHUB_ACTIONS === "true") {
  mkdirSync(RESULTS_DIRECTORY, { recursive: true });
  reporters.push(
    "--test-reporter=./scripts/unit-test-reporter.ts",
    "--test-reporter-destination=stdout",
    "--test-reporter=junit",
    `--test-reporter-destination=${RESULTS_DIRECTORY}/junit.xml`,
  );
}

const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", ...reporters, ...process.argv.slice(2), ...TEST_FILES],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
