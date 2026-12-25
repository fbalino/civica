/**
 * validate-design-system: one implementation of everything, all of it shown on
 * /design-system, and no chart drawn outside the kit.
 *
 *   npm run validate:design-system                      fail on any new finding
 *   npm run validate:design-system -- --list=<rule>     print every finding
 *   npm run validate:design-system -- --update-baseline lower the baseline
 *
 * The rules live in src/lib/design/system-gate.ts. What predates them is
 * recorded per rule and file in scripts/design-system-baseline.json, which only
 * goes down. The properties /design-system prints come from the components
 * themselves; run `npm run generate:design-system` after changing them.
 */
import { readFileSync } from "node:fs";

import { GROUP_ORDER } from "../src/app/design-system/registry/order";
import { buildCatalogue, CATALOGUE_FILE } from "../src/lib/design/catalogue";
import { SYSTEM_RULES, runSystemGate } from "../src/lib/design/system-gate";
import { readSource, runDesignGate } from "./design-gate";

const files = readSource();
const { findings, staleReasons } = runSystemGate(files);
if (staleReasons.length > 0) {
  console.error("✗ Reasons in HAND_MADE (src/lib/design/system-gate.ts) for elements that are gone:");
  for (const reason of staleReasons) console.error(`  ${reason}`);
  process.exit(1);
}

runDesignGate({
  name: "Design system",
  rules: SYSTEM_RULES,
  findings,
  baselinePath: "scripts/design-system-baseline.json",
  advice: "/design-system shows what there is and when to use it. If a part is missing, add it there first.",
});

if (`${JSON.stringify(buildCatalogue(process.cwd(), files, GROUP_ORDER), null, 1)}\n` !== readFileSync(CATALOGUE_FILE, "utf8")) {
  console.error(`✗ ${CATALOGUE_FILE} no longer matches the components. Run npm run generate:design-system.`);
  process.exit(1);
}
