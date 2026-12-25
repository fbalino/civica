/**
 * What the two design gates share: findings with a rule id, and a baseline of
 * older findings that can only go down.
 */

export interface Finding<Rule extends string = string> {
  rule: Rule;
  file: string;
  line: number;
  sample: string;
}

export interface GateFile {
  path: string;
  text: string;
}

/**
 * Findings allowed per rule and file. A file that is not listed allows none.
 * A rule that is not listed is new: --update-baseline records it once.
 */
export type Baseline<Rule extends string = string> = Partial<Record<Rule, Record<string, number>>>;

export function countFindings<Rule extends string>(findings: readonly Finding<Rule>[]): Baseline<Rule> {
  const counts: Baseline<Rule> = {};
  for (const { rule, file } of findings) {
    const files = (counts[rule] ??= {});
    files[file] = (files[file] ?? 0) + 1;
  }
  return counts;
}

export interface BaselineComparison<Rule extends string = string> {
  /** New findings: a count above the baseline for that rule and file. */
  regressions: { rule: Rule; file: string; count: number; allowed: number }[];
  /** How many findings the baseline still allows that no longer exist. */
  improvements: number;
  /** The baseline to write: known rules lowered, new rules recorded. */
  lowered: Baseline<Rule>;
}

/**
 * Rules whose record allows more in total than it did on the main branch.
 * Per rule, not per file, so that moving a file raises nothing. This is what
 * catches a count edited by hand, or a rule deleted to be recorded afresh.
 */
export function raisedSince(before: Baseline, now: Baseline): { rule: string; from: number; to: number }[] {
  const total = (files: Record<string, number> = {}) => Object.values(files).reduce((sum, count) => sum + count, 0);
  return Object.keys(before).flatMap((rule) => {
    const [from, to] = [total(before[rule]), now[rule] ? total(now[rule]) : Infinity];
    return to > from ? [{ rule, from, to }] : [];
  });
}

/** Once a rule is listed its counts only go down, and `{}` stays at zero. */
export function compareWithBaseline<Rule extends string>(
  rules: readonly Rule[],
  current: Baseline<NoInfer<Rule>>,
  baseline: Baseline<NoInfer<Rule>>,
): BaselineComparison<Rule> {
  const regressions: BaselineComparison<Rule>["regressions"] = [];
  const lowered: Baseline<Rule> = {};
  let improvements = 0;
  for (const rule of rules) {
    const now = current[rule] ?? {};
    const allowed = baseline[rule] ?? {};
    const next: Record<string, number> = (lowered[rule] = baseline[rule] ? {} : now);
    for (const [file, count] of Object.entries(now)) {
      if (count > (allowed[file] ?? 0)) regressions.push({ rule, file, count, allowed: allowed[file] ?? 0 });
    }
    for (const [file, limit] of Object.entries(allowed)) {
      const kept = Math.min(limit, now[file] ?? 0);
      improvements += limit - kept;
      if (kept > 0) next[file] = kept;
    }
  }
  return { regressions, improvements, lowered };
}
