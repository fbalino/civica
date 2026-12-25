/**
 * Dead-code gate (offline). Fails when a change adds a module nothing can
 * reach or an export nothing uses, compared with
 * scripts/dead-code-baseline.json.
 *
 *   npm run validate:dead-code
 *   npm run validate:dead-code -- --update-baseline
 *
 * `--update-baseline` only removes entries that are no longer dead. To keep
 * something unreachable on purpose, add it by hand with the reason. A part that
 * only /design-system shows goes under "waiting", with the page it is for.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { readRegistry } from "../src/lib/design/registry-source";
import { readSource } from "./design-gate";
import { compareDeadCode, findDeadCode, onlyInGallery, type DeadCodeBaseline } from "../src/lib/qa/dead-code";
import { readModuleGraph } from "../src/lib/qa/module-graph";

const root = process.cwd();
const baselinePath = path.join(root, "scripts/dead-code-baseline.json");
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

const baseline = readJson(baselinePath) as DeadCodeBaseline;
const { scripts } = readJson(path.join(root, "package.json")) as { scripts: Record<string, string> };
const graph = readModuleGraph(root);
const { added, resolved } = compareDeadCode(findDeadCode(graph, scripts), baseline);
// Only the parts it registers: what they are built from follows them.
const registered = new Set(readRegistry(readSource()).map(({ file }) => file));
const shown = onlyInGallery(graph, scripts).filter((file) => registered.has(file));
const waiting = baseline.waiting ?? {};
const unexplained = shown.filter((file) => !(file in waiting));
const arrived = Object.keys(waiting).filter((file) => !shown.includes(file));

if (process.argv.includes("--update-baseline")) {
  for (const file of resolved.modules) delete baseline.modules[file];
  for (const file of arrived) delete waiting[file];
  baseline.exports = baseline.exports.filter((entry) => !resolved.exports.includes(entry));
  writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`Removed ${resolved.modules.length + resolved.exports.length} baseline entries.`);
} else {
  for (const entry of [...resolved.modules, ...resolved.exports, ...arrived]) {
    console.log(`RATCHET: ${entry} is no longer dead; run with --update-baseline.`);
  }
}

if (added.modules.length > 0 || added.exports.length > 0 || unexplained.length > 0) {
  for (const file of unexplained) {
    console.error(`✗ ${file}: only /design-system uses it. Name the page that waits for it under "waiting" in the baseline`);
  }
  for (const file of added.modules) {
    console.error(`✗ ${file}: no page, route, npm command or script reaches it`);
  }
  for (const entry of added.exports) {
    const [file, name] = entry.split("#");
    console.error(`✗ ${file}: nothing uses the export "${name}"`);
  }
  console.error("\nDelete it, or use it. See scripts/validate-dead-code.ts to keep it on purpose.");
  process.exit(1);
}
console.log(
  `PASS: no new dead code (${Object.keys(baseline.modules).length} modules and ${baseline.exports.length} exports in the baseline).`,
);
