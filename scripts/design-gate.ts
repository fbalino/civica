/**
 * The command line both design gates share: list findings, compare them with a
 * baseline that only goes down, and say what to do instead.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { compareWithBaseline, countFindings, raisedSince, type Baseline, type Finding, type GateFile } from "../src/lib/design/ratchet";

/** Every source file under src that git tracks or would add. */
export function readSource(): GateFile[] {
  const paths = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\n")
    .filter((path) => /\.(?:css|tsx?)$/.test(path) && existsSync(path));
  return [...new Set(paths)].map((path) => ({ path, text: readFileSync(path, "utf8") }));
}

/** The record as the main branch has it. Null where git cannot say: a checkout of one commit, or a file main does not have yet. */
function recordOnMain(path: string): Baseline | null {
  try {
    const base = execFileSync("git", ["merge-base", "HEAD", "origin/main"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return JSON.parse(execFileSync("git", ["show", `${base}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) as Baseline;
  } catch {
    return null;
  }
}

export function runDesignGate<Rule extends string>({ name, rules, findings, baselinePath, advice }: {
  /** What drifted, for the first and last line of the output. */
  name: string;
  rules: Readonly<Record<Rule, string>>;
  findings: readonly Finding<Rule>[];
  baselinePath: string;
  advice: string;
}): void {
  const listed = process.argv.find((argument) => argument.startsWith("--list="))?.slice("--list=".length);
  if (listed) {
    for (const { rule, file, line, sample } of findings) {
      if (rule === listed) console.log(`${file}:${line}  ${sample}`);
    }
    process.exit(0);
  }

  const ids = Object.keys(rules) as Rule[];
  const update = process.argv.includes("--update-baseline");
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline<Rule>;
  const { regressions, improvements, lowered } = compareWithBaseline(ids, countFindings(findings), baseline);
  if (update) {
    writeFileSync(baselinePath, `${JSON.stringify(lowered, null, 2)}\n`);
    const recorded = ids.filter((rule) => !baseline[rule]);
    console.log(`Baseline lowered by ${improvements}${recorded.length > 0 ? `; first recorded: ${recorded.join(", ")}` : ""}.`);
  }

  const known = new Set<string>(ids);
  const raised = raisedSince(recordOnMain(baselinePath) ?? {}, update ? lowered : baseline).filter(({ rule }) => known.has(rule));
  if (raised.length > 0) {
    console.error(`✗ ${name}: ${baselinePath} allows more than it does on main. It only goes down.\n`);
    for (const { rule, from, to } of raised) console.error(`  ${rule}: ${to === Infinity ? "deleted" : `${from} to ${to}`}`);
    process.exit(1);
  }

  const blocking = update ? regressions.filter(({ rule }) => baseline[rule]) : regressions;
  if (blocking.length > 0) {
    console.error(`✗ ${name}\n`);
    for (const rule of ids) {
      const broken = blocking.filter((regression) => regression.rule === rule);
      if (broken.length === 0) continue;
      console.error(`${rule}: ${rules[rule]}`);
      for (const { file, count, allowed } of broken) {
        console.error(`  ${file}: ${count} (baseline ${allowed})`);
        for (const finding of findings.filter((item) => item.rule === rule && item.file === file).slice(0, 5)) {
          console.error(`    ${finding.line}: ${finding.sample}`);
        }
      }
      console.error("");
    }
    console.error(advice);
    process.exit(1);
  }

  if (!update) {
    const total = Object.values<Record<string, number>>(baseline as Record<string, Record<string, number>>)
      .flatMap((files) => Object.values(files))
      .reduce((sum, count) => sum + count, 0);
    console.log(
      `✓ ${name}: nothing new (${total - improvements} recorded findings remain${improvements > 0 ? `; ${improvements} fixed, run with --update-baseline` : ""}).`,
    );
  }
}
