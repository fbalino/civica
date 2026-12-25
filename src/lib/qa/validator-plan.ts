/**
 * Sorts every `validate:*` command into the build and pull-request gates, the
 * weekly offline run, and the ones that need something outside the repository.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export interface ValidatorPlan {
  gates: string[];
  scheduled: string[];
  needsAccess: { name: string; needs: string }[];
}

/**
 * Files outside package.json that may name the commands a gate runs. A gate
 * named somewhere else would also run weekly, which wastes a minute and hides
 * nothing.
 */
const GATE_SOURCES = [
  ".github/workflows/ci.yml",
  "scripts/vercel-build.ts",
  "src/lib/ci/claims-docs-gate.ts",
  "src/lib/platform/gate-registry.ts",
];

const DATABASE = "a database URL";
const RESEARCH_INPUTS = "the protected Index research inputs (CIVICA_RESEARCH_INPUT_DIR)";

/** Commands without `:live` in their name that still cannot run offline. */
export const NEEDS_ACCESS: Readonly<Record<string, string>> = {
  "validate:ci-tournament-panel:v2": DATABASE,
  "validate:ci-tournament-panel:v3": DATABASE,
  "validate:governance-evidence": DATABASE,
  "validate:index-tournament-baselines": DATABASE,
  "validate:k1-tournament-candidate": DATABASE,
  "validate:k1-uncertainty-inputs": DATABASE,
  "validate:k2-concordance-prototype": DATABASE,
  "validate:k3-ledger-prototype": DATABASE,
  "validate:k4-pairing-prototype": DATABASE,
  "validate:k5-relation-candidates": DATABASE,
  "validate:longitudinal-validation-inputs": DATABASE,
  "validate:pulse-jurisdiction-attribution:fixture": DATABASE,
  "validate:pulse-prospective-start": DATABASE,
  "validate:release-quality": DATABASE,
  "validate:territory-engravings": DATABASE,
  "validate:index-dimensionality": RESEARCH_INPUTS,
  "validate:index-incremental-information": RESEARCH_INPUTS,
  "validate:index-longitudinal": RESEARCH_INPUTS,
  "validate:index-oos-validation": RESEARCH_INPUTS,
  "validate:index-sensitivity": RESEARCH_INPUTS,
  "validate:index-subgroup-fairness": RESEARCH_INPUTS,
  "validate:index-validity": RESEARCH_INPUTS,
  "validate:statistical-replay": RESEARCH_INPUTS,
  "validate:visual-baselines": "approved screenshots, which do not exist until the redesign is signed off",
  "validate:index-change-control:run": "the time to rerun every check that validate:index-change-control lists",
};

export function sortValidators(
  scripts: Readonly<Record<string, string>>,
  gateText: string,
  needsAccess: Readonly<Record<string, string>> = NEEDS_ACCESS,
): ValidatorPlan {
  const names = Object.keys(scripts);
  const mentioned = (text: string) =>
    names.filter((name) =>
      new RegExp(`(?<![\\w:-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w:-])`).test(text),
    );
  const gates = new Set<string>();
  const queue = [
    "build",
    "vercel-build",
    ...mentioned(gateText).filter((name) => name.includes(":")),
  ];
  while (queue.length > 0) {
    const name = queue.pop()!;
    if (gates.has(name) || scripts[name] === undefined) continue;
    gates.add(name);
    queue.push(
      `pre${name}`,
      ...Array.from(scripts[name].matchAll(/npm run (?:--[\w-]+ )*([\w:-]+)/g), (match) => match[1]!),
    );
  }

  const plan: ValidatorPlan = { gates: [], scheduled: [], needsAccess: [] };
  for (const name of names.filter((candidate) => candidate.startsWith("validate:"))) {
    const needs = needsAccess[name] ?? (/:live(?::|$)/.test(name) ? DATABASE : undefined);
    if (gates.has(name)) plan.gates.push(name);
    else if (needs) plan.needsAccess.push({ name, needs });
    else plan.scheduled.push(name);
  }
  return plan;
}

export function planValidators(root: string): ValidatorPlan {
  const read = (file: string) => readFileSync(path.join(root, file), "utf8");
  const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
  const sources = GATE_SOURCES.filter((file) => existsSync(path.join(root, file)));
  return sortValidators(scripts, sources.map(read).join("\n"));
}
