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

export interface WeeklyValidatorRun {
  name: string;
  commands: string[];
}

export interface WeeklyValidatorPlan {
  runs: WeeklyValidatorRun[];
  uniqueCommands: number;
  skippedGateCommands: number;
  skippedTestCommands: number;
  skippedDuplicateCommands: number;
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
const UNIT_TEST_FILE = /^(?:src|scripts)\/.*\.test\.ts$/;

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

/** Expand a package script into ordered leaf shell commands. */
export function expandScriptLeaves(
  scripts: Readonly<Record<string, string>>,
  name: string,
  seen: ReadonlySet<string> = new Set(),
): string[] {
  const command = scripts[name];
  if (!command || seen.has(name)) return [];
  const next = new Set(seen);
  next.add(name);
  const leaves: string[] = [];
  for (const part of command.split(/\s*&&\s*/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^npm run (?:--[\w-]+ )*([\w:-]+)$/);
    if (match && scripts[match[1]!]) {
      leaves.push(...expandScriptLeaves(scripts, match[1]!, next));
    } else {
      leaves.push(trimmed);
    }
  }
  return leaves;
}

/**
 * True when a leaf command only invokes Node's test runner on files already
 * covered by `npm test` (`src/**\/*.test.ts` and `scripts/**\/*.test.ts`).
 */
export function isCoveredByUnitTests(command: string): boolean {
  const match = command.match(/^node --import tsx --test (.+)$/);
  if (!match) return false;
  const files = match[1]!.trim().split(/\s+/);
  return files.length > 0 && files.every((file) => UNIT_TEST_FILE.test(file));
}

/**
 * Deduplicate weekly validator leaf commands while omitting anything already
 * run by a gate or by `npm test`. Preserves `A && B` ordering when a compound
 * script continues from an earlier single-step command.
 */
export function sortWeeklyValidatorRuns(
  scripts: Readonly<Record<string, string>>,
  plan: ValidatorPlan,
): WeeklyValidatorPlan {
  const gateLeaves = new Set(
    plan.gates.flatMap((name) => expandScriptLeaves(scripts, name)),
  );
  const commandOwner = new Map<string, WeeklyValidatorRun>();
  const runs: WeeklyValidatorRun[] = [];
  let skippedGateCommands = 0;
  let skippedTestCommands = 0;
  let skippedDuplicateCommands = 0;

  for (const name of plan.scheduled) {
    const expanded = expandScriptLeaves(scripts, name);
    let currentRun: WeeklyValidatorRun | undefined;
    for (const command of expanded) {
      if (gateLeaves.has(command)) {
        skippedGateCommands++;
        continue;
      }
      if (isCoveredByUnitTests(command)) {
        skippedTestCommands++;
        continue;
      }
      const existing = commandOwner.get(command);
      if (existing) {
        skippedDuplicateCommands++;
        // If this compound script continues after an already-queued leaf,
        // attach the remaining steps to that same sequential chain.
        if (!currentRun) currentRun = existing;
        continue;
      }
      if (!currentRun) {
        currentRun = { name, commands: [] };
        runs.push(currentRun);
      }
      currentRun.commands.push(command);
      commandOwner.set(command, currentRun);
    }
  }

  return {
    runs,
    uniqueCommands: commandOwner.size,
    skippedGateCommands,
    skippedTestCommands,
    skippedDuplicateCommands,
  };
}

function readPackageScripts(root: string): Record<string, string> {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
    scripts: Record<string, string>;
  };
  return pkg.scripts;
}

export function planValidators(root: string): ValidatorPlan {
  const read = (file: string) => readFileSync(path.join(root, file), "utf8");
  const scripts = readPackageScripts(root);
  const sources = GATE_SOURCES.filter((file) => existsSync(path.join(root, file)));
  return sortValidators(scripts, sources.map(read).join("\n"));
}

export function planWeeklyValidatorRuns(root: string): {
  plan: ValidatorPlan;
  weekly: WeeklyValidatorPlan;
} {
  const scripts = readPackageScripts(root);
  const plan = planValidators(root);
  return { plan, weekly: sortWeeklyValidatorRuns(scripts, plan) };
}
