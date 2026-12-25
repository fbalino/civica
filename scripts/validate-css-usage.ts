/**
 * validate-css-usage — no dead, misplaced, or missing component CSS.
 *
 *   npm run validate:css-usage             fail on any finding
 *   npm run validate:css-usage -- --prune  delete rules for unused classes
 *
 * Deterministic, DB-free, network-free. See src/lib/design/css-usage.ts.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { analyzeCssUsage, pruneClasses, type SourceTree } from "../src/lib/design/css-usage";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "src", "content"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
})
  .split("\n")
  .filter((file) => file && existsSync(file));
const tree: SourceTree = { files: [...new Set(files)], read: (file) => readFileSync(file, "utf8") };

const report = analyzeCssUsage(tree);

if (process.argv.includes("--prune")) {
  const bySheet = Map.groupBy(report.unused, (finding) => finding.stylesheet);
  for (const [sheet, findings] of bySheet) {
    const before = tree.read(sheet);
    const after = pruneClasses(before, new Set(findings.map((finding) => finding.className)));
    writeFileSync(sheet, after);
    console.log(`${sheet}: ${findings.length} classes, ${before.split("\n").length - after.split("\n").length} lines removed`);
  }
  process.exit(0);
}

const problems = [
  ...report.unused.map(({ stylesheet, className }) => `unused: .${className} in ${stylesheet} is named by no code`),
  ...report.misplaced.map(
    ({ stylesheet, className }) => `misplaced: .${className} in ${stylesheet} is used only outside the routes that load it`,
  ),
  ...report.uncovered.map(
    ({ entry, className, definedIn }) => `uncovered: ${entry} uses .${className}, defined only in ${definedIn.join(", ")}, which it does not load`,
  ),
  ...report.undefined.map(({ file, className }) => `undefined: ${file} writes .${className}, which no stylesheet names`),
];
if (problems.length > 0) {
  console.error(`✗ CSS usage: ${problems.length} problem(s)\n`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error("\nUnused rules: rerun with --prune. Misplaced or uncovered: move the rules, or import the stylesheet where the class is used. Undefined: use the class or component that has the rules, or delete the name.");
  process.exit(1);
}
console.log(`✓ CSS usage: every class is used where it loads, across ${report.sheetsByEntry.size} route entries.`);
