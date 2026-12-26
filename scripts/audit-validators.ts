/**
 * Runs every distinct offline validator command that no build or pull-request
 * gate and no `npm test` run already covers.
 *
 *   npm run audit:validators
 *   npm run audit:validators -- --list
 *
 * ADR-2026-001 keeps these checks out of the blocking path. Without a run of
 * their own they broke unseen, so the weekly workflow runs them all and shows
 * what fails. The set is derived from package.json: a new `validate:*` command
 * is either reached by a gate, listed in NEEDS_ACCESS with what it needs, or
 * expanded and deduplicated here.
 */
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import path from "node:path";

import { planWeeklyValidatorRuns, type WeeklyValidatorRun } from "../src/lib/qa/validator-plan";

function runCommand(command: string, env: NodeJS.ProcessEnv): Promise<{ code: number; output: string }> {
  const [bin, ...args] = command.trim().split(/\s+/);
  return new Promise((resolve) => {
    const child = spawn(bin!, args, { env });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ code: 1, output: error.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

async function main(): Promise<void> {
  const { plan, weekly } = planWeeklyValidatorRuns(process.cwd());
  if (process.argv.includes("--list")) {
    console.log(`Gates (${plan.gates.length}):\n  ${plan.gates.join("\n  ")}`);
    console.log(
      `\nRun here (${weekly.runs.length} chains, ${weekly.uniqueCommands} unique leaf commands from ${plan.scheduled.length} scheduled scripts):`,
    );
    for (const run of weekly.runs) {
      console.log(`  ${run.commands.join(" && ")}`);
    }
    console.log(
      `\nSkipped: ${weekly.skippedGateCommands} already in gates, ${weekly.skippedTestCommands} covered by npm test, ${weekly.skippedDuplicateCommands} duplicates.`,
    );
    console.log(`\nNeed more than the repository (${plan.needsAccess.length}):`);
    for (const { name, needs } of plan.needsAccess) console.log(`  ${name}: ${needs}`);
    return;
  }

  const binDir = path.join(process.cwd(), "node_modules", ".bin");
  // A stray credential must not turn an offline check into a live one.
  const env = {
    ...process.env,
    DATABASE_URL: "",
    PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
  };
  const queue: WeeklyValidatorRun[] = [...weekly.runs];
  const failed: { label: string; output: string }[] = [];
  let passedCommands = 0;

  const execute = async (run: WeeklyValidatorRun) => {
    for (const command of run.commands) {
      const result = await runCommand(command, env);
      console.log(`${result.code === 0 ? "ok  " : "FAIL"} ${command}`);
      if (result.code === 0) {
        passedCommands++;
      } else {
        failed.push({ label: command, output: result.output });
        break;
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, async () => {
      for (let run = queue.shift(); run; run = queue.shift()) await execute(run);
    }),
  );

  for (const { label, output } of failed) {
    console.error(`\n=== ${label} ===\n${output.trim().split("\n").slice(-15).join("\n")}`);
  }
  console.log(`\n${passedCommands} of ${weekly.uniqueCommands} passed (${failed.length} failed chain(s)).`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
