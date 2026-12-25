import { globSync, readFileSync } from "node:fs";

import {
  CANONICAL_CI_WORKFLOW,
  ciScriptGraphErrors,
  ciTransitiveGateErrors,
  ciWorkflowCommandListing,
  ciWorkflowErrors,
} from "../src/lib/platform/ci-workflow-contract";
import { CLAIMS_DOCS_GATE_MANIFEST } from "../src/lib/ci/claims-docs-gate";
import { browserSuiteErrors, waitingTests, WAITING_SPECS } from "../src/lib/qa/browser-suites";

const source = readFileSync(CANONICAL_CI_WORKFLOW, "utf8");
const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
  scripts?: Record<string, string>;
};
const specs = globSync("e2e/**/*.spec.ts").sort().map((path) => ({ path, text: readFileSync(path, "utf8") }));
const errors = [
  ...ciWorkflowErrors(source),
  ...ciScriptGraphErrors(packageJson.scripts ?? {}),
  ...ciTransitiveGateErrors(CLAIMS_DOCS_GATE_MANIFEST.checks),
  ...browserSuiteErrors({
    specs,
    commands: ciWorkflowCommandListing(source).map(({ command }) => command),
    scripts: packageJson.scripts ?? {},
  }),
];

if (errors.length > 0) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  console.error(`FAIL — ${errors.length} canonical CI contract problem(s).`);
  process.exit(1);
}

console.log(
  "PASS — CI runs every required check once, credential-free, behind one fail-closed verify job.",
);

const waiting = waitingTests(specs);
console.log(
  `${specs.length - Object.keys(WAITING_SPECS).length} of ${specs.length} browser specs run on every pull request; ${waiting.length} tests wait for records or approved screenshots.`,
);

if (process.argv.includes("--list")) {
  for (const { job, command } of ciWorkflowCommandListing(source)) {
    console.log(`${job}: ${command}`);
  }
  console.log("\nBrowser tests no pull request runs:");
  for (const line of waiting) console.log(`  ${line}`);
}
