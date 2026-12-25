/**
 * PLT-002 — deterministic, enforceable lint gate.
 *
 * `npm run lint` scans all owned source (the eslint flat config ignores
 * generated and vendored trees). This gate turns its output into a ratchet:
 * the known errors and warnings are frozen in `scripts/lint-baseline.json`,
 * keyed by `<file>\t<ruleId>`, so a NEW violation — a new file/rule pair or a
 * higher count on an existing one — fails, while the backlog can only shrink.
 * This mirrors the design-token baseline.
 *
 * After fixing violations, run with `--update-baseline` to lower the counts.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type LintCounts = Record<string, number>;
export type LintReport = { errors: LintCounts; warnings: LintCounts };
type Baseline = LintReport & { note: string };

type EslintMessage = { ruleId: string | null; severity: number };
export type EslintResult = { filePath: string; messages: EslintMessage[] };

const BASELINE_PATH = resolve("scripts/lint-baseline.json");
/** ESLint exits 0 or 1 when it linted; 2 means it crashed or was misconfigured. */
const ESLINT_LINTED = new Set<number | null>([0, 1]);

export function countLintMessages(
  results: readonly EslintResult[],
  root: string,
): LintReport {
  const report: LintReport = { errors: {}, warnings: {} };
  for (const result of results) {
    const file = relative(root, result.filePath);
    for (const message of result.messages) {
      const counts = message.severity === 2 ? report.errors : report.warnings;
      const key = `${file}\t${message.ruleId ?? "unknown"}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return report;
}

/** Splits differences from the baseline into new violations and paid-down ones. */
export function compareWithBaseline(
  current: LintCounts,
  baseline: LintCounts,
): { regressions: string[]; improvements: string[] } {
  const regressions: string[] = [];
  const improvements: string[] = [];
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)]);
  for (const key of [...keys].sort()) {
    const count = current[key] ?? 0;
    const allowed = baseline[key] ?? 0;
    const label = `${key.replace("\t", " — ")} (${count}, baseline ${allowed})`;
    if (count > allowed) regressions.push(label);
    if (count < allowed) improvements.push(label);
  }
  return { regressions, improvements };
}

function total(counts: LintCounts): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function sorted(counts: LintCounts): LintCounts {
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
}

function runEslint(): EslintResult[] {
  const workers = Math.min(4, availableParallelism());
  const eslint = spawnSync(
    "npx",
    ["eslint", "--concurrency", String(workers), "-f", "json"],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  if (eslint.error) throw eslint.error;
  if (!ESLINT_LINTED.has(eslint.status)) {
    throw new Error(`eslint could not lint (exit ${eslint.status}):\n${eslint.stderr}`);
  }
  return JSON.parse(eslint.stdout) as EslintResult[];
}

function main(): void {
  const report = countLintMessages(runEslint(), process.cwd());
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline;

  if (process.argv.includes("--update-baseline")) {
    const next: Baseline = {
      note: baseline.note,
      errors: sorted(report.errors),
      warnings: sorted(report.warnings),
    };
    writeFileSync(BASELINE_PATH, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`Baseline updated: ${total(report.errors)} error(s), ${total(report.warnings)} warning(s).`);
    return;
  }

  let failures = 0;
  for (const kind of ["errors", "warnings"] as const) {
    const { regressions, improvements } = compareWithBaseline(report[kind], baseline[kind]);
    for (const line of regressions) console.error(`NEW ${kind}: ${line}`);
    for (const line of improvements) console.log(`RATCHET ${kind}: ${line}; lower the baseline`);
    failures += regressions.length;
  }

  if (failures > 0) {
    console.error(
      `\nFAIL — ${failures} new lint violation group(s). Fix them, or (only with cause) update scripts/lint-baseline.json.`,
    );
    process.exit(1);
  }
  console.log(
    `PASS — no new lint violations. ${total(report.errors)} error(s) and ${total(report.warnings)} warning(s) remain in the baseline backlog.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
