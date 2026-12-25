/**
 * Runs every offline validator that no build or pull-request gate runs.
 *
 *   npm run audit:validators
 *   npm run audit:validators -- --list
 *
 * ADR-2026-001 keeps these checks out of the blocking path. Without a run of
 * their own they broke unseen, so the weekly workflow runs them all and shows
 * what fails. The set is derived from package.json: a new `validate:*` command
 * is either reached by a gate, listed below with what it needs, or run here.
 */
import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";

import { planValidators } from "../src/lib/qa/validator-plan";

async function main(): Promise<void> {
  const plan = planValidators(process.cwd());
  if (process.argv.includes("--list")) {
    console.log(`Gates (${plan.gates.length}):\n  ${plan.gates.join("\n  ")}`);
    console.log(`\nRun here (${plan.scheduled.length}):\n  ${plan.scheduled.join("\n  ")}`);
    console.log(`\nNeed more than the repository (${plan.needsAccess.length}):`);
    for (const { name, needs } of plan.needsAccess) console.log(`  ${name}: ${needs}`);
    return;
  }

  // A stray credential must not turn an offline check into a live one.
  const env = { ...process.env, DATABASE_URL: "" };
  const queue = [...plan.scheduled];
  const failed: { name: string; output: string }[] = [];
  const run = (name: string) =>
    new Promise<void>((resolve) => {
      const child = spawn("npm", ["run", "--silent", name], { env });
      let output = "";
      child.stdout.on("data", (chunk) => (output += chunk));
      child.stderr.on("data", (chunk) => (output += chunk));
      child.on("close", (code) => {
        console.log(`${code === 0 ? "ok  " : "FAIL"} ${name}`);
        if (code !== 0) failed.push({ name, output });
        resolve();
      });
    });
  await Promise.all(
    Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) await run(name);
    }),
  );

  for (const { name, output } of failed) {
    console.error(`\n=== ${name} ===\n${output.trim().split("\n").slice(-15).join("\n")}`);
  }
  console.log(`\n${plan.scheduled.length - failed.length} of ${plan.scheduled.length} passed.`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
