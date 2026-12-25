/**
 * Runs one named set of gates from `src/lib/platform/gate-registry.ts` in
 * parallel, reports every failure, and exits 1 if there was any.
 *
 *   npm run validate:build-gates    everything `build:core` checks before next build
 *   npm run validate:ci-gates       the same plus the prebuild:ci gates, as GitHub runs it
 *   npm run validate:claims-docs    the claims-and-documentation gate alone
 *   npm run validate:preview-gates  what a pull-request preview checks
 *
 * GATE_CONCURRENCY overrides the number of gates that run at once.
 */
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";

import {
  evaluateGate,
  seededFixtureProblems,
  type GateManifest,
} from "../src/lib/ci/claims-docs-gate";
import { GATE_SETS, isGateSetName, type GateSet } from "../src/lib/platform/gate-registry";
import { runGates, type GateResult } from "../src/lib/platform/gate-runner";

const inGitHubActions = process.env.GITHUB_ACTIONS === "true";

function seconds(durationMs: number): string {
  return `${(durationMs / 1000).toFixed(1)}s`;
}

function concurrency(): number {
  const override = process.env.GATE_CONCURRENCY;
  if (override !== undefined) return Number(override);
  return Math.min(8, Math.max(2, availableParallelism()));
}

function printResult(result: GateResult): void {
  const title = `${result.ok ? "PASS" : "FAIL"} ${result.gate} (${seconds(result.durationMs)})`;
  // GitHub folds a group, so a failing gate is printed open.
  const folded = inGitHubActions && result.ok;
  console.log(folded ? `::group::${title}` : `\n--- ${title}`);
  process.stdout.write(result.output.endsWith("\n") ? result.output : `${result.output}\n`);
  if (folded) console.log("::endgroup::");
}

function printFailures(failures: readonly GateResult[], total: number): void {
  console.error(`\nFAILED — ${failures.length} of ${total} gates:`);
  for (const { gate, failure } of failures) {
    console.error(`  npm run ${gate}  (${failure})`);
    if (inGitHubActions) console.log(`::error title=Gate failed::npm run ${gate} (${failure})`);
  }
}

/** Reports the claims manifest by category; returns false when any category failed. */
function reportClaims(manifest: GateManifest, results: readonly GateResult[]): boolean {
  const passedByGate = new Map(results.map((result) => [result.gate, result.ok]));
  const evaluation = evaluateGate(
    manifest,
    Object.fromEntries(
      manifest.checks.flatMap((check) => {
        const passed = passedByGate.get(check.npmScript);
        return passed === undefined ? [] : [[check.id, passed]];
      }),
    ),
  );
  if (evaluation.ok) {
    console.log("PASS — all claims-and-documentation checks passed across all seven categories.");
  } else {
    console.error(
      `FAILED — claims and documentation: ${evaluation.failedChecks.join(", ")} (${evaluation.failedCategories.join(", ")})`,
    );
  }
  return evaluation.ok;
}

export async function runGateSet(name: string | undefined): Promise<boolean> {
  if (!isGateSetName(name)) {
    console.error(`Unknown gate set "${name}". Use one of: ${Object.keys(GATE_SETS).join(", ")}.`);
    return false;
  }
  const { gates, claims }: GateSet = GATE_SETS[name];

  if (claims) {
    const problems = seededFixtureProblems(claims);
    if (problems.length > 0) {
      console.error("FAILED — the claims-docs gate no longer fails closed:");
      for (const problem of problems) console.error(`  ${problem}`);
      return false;
    }
  }

  const startedAt = performance.now();
  const results = await runGates(gates, {
    concurrency: concurrency(),
    toCommand: (gate) => ({ command: "npm", args: ["run", ...gate.split(" ")] }),
    onResult: printResult,
    onWaiting: (running) => console.log(`Still running: ${running.join(", ")}`),
  });

  const failures = results.filter((result) => !result.ok);
  const slowest = [...results].sort((a, b) => b.durationMs - a.durationMs).slice(0, 5);
  console.log(
    `\n${results.length - failures.length} of ${results.length} gates passed in ${seconds(performance.now() - startedAt)}. ` +
      `Slowest: ${slowest.map((result) => `${result.gate} ${seconds(result.durationMs)}`).join(", ")}.`,
  );
  const claimsOk = claims ? reportClaims(claims, results) : true;
  if (failures.length > 0) printFailures(failures, results.length);
  return failures.length === 0 && claimsOk;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void runGateSet(process.argv[2]).then((ok) => {
    process.exitCode = ok ? 0 : 1;
  });
}
