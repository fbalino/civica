/**
 * validate-design-tokens — no hard-coded design values, no broken tokens.
 *
 *   npm run validate:design-tokens                      fail on any new finding
 *   npm run validate:design-tokens -- --list=<rule>     print every finding
 *   npm run validate:design-tokens -- --update-baseline lower the baseline
 *
 * The rules live in src/lib/design/token-gate.ts. Findings that predate a rule
 * are recorded per rule and file in scripts/design-token-baseline.json. That
 * record is a ratchet: --update-baseline lowers counts and never raises them.
 * Moving a file with recorded findings therefore means fixing them, or moving
 * its entry by hand in the same change.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import {
  compareWithBaseline,
  countFindings,
  RULES,
  runTokenGate,
  type Baseline,
  type RuleId,
} from "../src/lib/design/token-gate";

const BASELINE_PATH = "scripts/design-token-baseline.json";

const paths = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\n")
  .filter((path) => /\.(?:css|tsx?)$/.test(path) && existsSync(path));
const findings = runTokenGate([...new Set(paths)].map((path) => ({ path, text: readFileSync(path, "utf8") })));

const listed = process.argv.find((argument) => argument.startsWith("--list="))?.slice("--list=".length);
if (listed) {
  for (const { rule, file, line, sample } of findings) {
    if (rule === listed) console.log(`${file}:${line}  ${sample}`);
  }
  process.exit(0);
}

const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline;
const { regressions, improvements, lowered } = compareWithBaseline(countFindings(findings), baseline);

if (process.argv.includes("--update-baseline")) {
  writeFileSync(BASELINE_PATH, `${JSON.stringify(lowered, null, 2)}\n`);
  const recorded = (Object.keys(RULES) as RuleId[]).filter((rule) => !baseline[rule]);
  console.log(`Baseline lowered by ${improvements}${recorded.length > 0 ? `; first recorded: ${recorded.join(", ")}` : ""}.`);
}

const blocking = process.argv.includes("--update-baseline")
  ? regressions.filter((regression) => baseline[regression.rule])
  : regressions;
if (blocking.length > 0) {
  console.error("✗ DESIGN-TOKEN DRIFT\n");
  for (const rule of Object.keys(RULES) as RuleId[]) {
    const broken = blocking.filter((regression) => regression.rule === rule);
    if (broken.length === 0) continue;
    console.error(`${rule}: ${RULES[rule]}`);
    for (const { file, count, allowed } of broken) {
      console.error(`  ${file}: ${count} (baseline ${allowed})`);
      for (const finding of findings.filter((item) => item.rule === rule && item.file === file).slice(0, 5)) {
        console.error(`    ${finding.line}: ${finding.sample}`);
      }
    }
    console.error("");
  }
  console.error("If no token fits, add one to src/app/styles/tokens.css, /design-system, and DESIGN.md first.");
  process.exit(1);
}

if (!process.argv.includes("--update-baseline")) {
  const total = Object.values(baseline).reduce((sum, files) => sum + Object.values(files).reduce((a, b) => a + b, 0), 0);
  console.log(
    `✓ No new design-token drift (${total - improvements} recorded findings remain${improvements > 0 ? `; ${improvements} fixed, run with --update-baseline` : ""}).`,
  );
}
