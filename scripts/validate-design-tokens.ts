/**
 * validate-design-tokens: no hard-coded design values, no broken tokens.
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
import { RULES, runTokenGate } from "../src/lib/design/token-gate";
import { readSource, runDesignGate } from "./design-gate";

runDesignGate({
  name: "Design tokens",
  rules: RULES,
  findings: runTokenGate(readSource()),
  baselinePath: "scripts/design-token-baseline.json",
  advice: "If no token fits, add one to src/app/styles/tokens.css first. DESIGN.md says which role to use.",
});
