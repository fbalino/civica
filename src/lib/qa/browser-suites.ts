/**
 * Where every browser spec runs. A spec belongs to a step of the pull-request
 * workflow, or it is listed here with what it waits for. A spec in neither place
 * would break without anybody seeing it.
 *
 * `npm run validate:ci-workflow` checks this; `-- --list` prints what waits.
 */
import ts from "typescript";

import type { GateFile } from "../design/ratchet";

const RECORDS = "Records: a fixture database for the workflow, which has no credentials.";

/** Specs no step runs. Run them by hand against a server that has what they wait for. */
export const WAITING_SPECS: Readonly<Record<string, string>> = {
  "e2e/atl-014-source-native-compare.spec.ts": RECORDS,
  "e2e/atl-015-source-native-map.spec.ts": RECORDS,
  "e2e/atl-020-change-history.spec.ts": RECORDS,
  "e2e/country-data-page.spec.ts": RECORDS,
  "e2e/country-page.spec.ts": RECORDS,
  "e2e/country-strip.spec.ts": RECORDS,
  "e2e/exp-023-accessible-names.spec.ts": RECORDS,
  "e2e/exp-033-atlas-accessibility.spec.ts": RECORDS,
  "e2e/exp-044-design-composition.spec.ts": RECORDS,
  "e2e/home-page.spec.ts": RECORDS,
  "e2e/qa-010-reader-journeys.spec.ts": RECORDS,
  "e2e/qa-013-visual-regression.spec.ts": "Screenshots of the redesign, once the owner has approved it.",
};

export interface SpecTest {
  title: string;
  /** `needsRecords()` skips it always, or `needsRecords(condition)` in some of its cases. */
  waits: "always" | "sometimes" | "never";
}

/** Every `test("title", …)` in a spec, with whether it waits for records. */
export function specTests({ path, text }: GateFile): SpecTest[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const calls = (node: ts.Node, name: string): ts.CallExpression[] => {
    const found: ts.CallExpression[] = [];
    const visit = (inner: ts.Node): void => {
      if (ts.isCallExpression(inner) && inner.expression.getText(source) === name) found.push(inner);
      ts.forEachChild(inner, visit);
    };
    visit(node);
    return found;
  };
  // A guard in `beforeEach` stands for every test of the group, or of the file.
  const hooks = calls(source, "test.beforeEach").filter((hook) => calls(hook, "needsRecords").length > 0);
  const groupOf = (node: ts.Node): ts.Node => (ts.isBlock(node.parent) || ts.isSourceFile(node.parent) ? node.parent : groupOf(node.parent));
  const within = (node: ts.Node, group: ts.Node): boolean => node === group || (node.parent !== undefined && within(node.parent, group));
  return calls(source, "test").flatMap((call) => {
    const [title] = call.arguments;
    if (call.arguments.length < 2 || !title) return [];
    const guards = [call, ...hooks.filter((hook) => within(call, groupOf(hook)))].flatMap((node) => calls(node, "needsRecords"));
    const waits = guards.length === 0 ? "never" : guards.some((guard) => guard.arguments.length === 0) ? "always" : "sometimes";
    return [{ title: title.getText(source).slice(1, -1), waits }];
  });
}

export interface BrowserSuiteInput {
  /** Every `e2e/*.spec.ts` in the repository. */
  specs: readonly GateFile[];
  /** The commands of the pull-request workflow. */
  commands: readonly string[];
  scripts: Readonly<Record<string, string | undefined>>;
  waiting?: Readonly<Record<string, string>>;
}

export function browserSuiteErrors({ specs, commands, scripts, waiting = WAITING_SPECS }: BrowserSuiteInput): string[] {
  const errors: string[] = [];
  const steps = new Map<string, string[]>();
  for (const command of commands) {
    const script = /^npm run (\S+)$/.exec(command)?.[1];
    if (!script) continue;
    for (const [spec] of scripts[script]?.matchAll(/\be2e\/\S+\.spec\.ts\b/g) ?? []) {
      steps.set(spec, [...(steps.get(spec) ?? []), script]);
    }
  }

  const paths = new Set(specs.map(({ path }) => path));
  for (const spec of specs) {
    const { path } = spec;
    const ranBy = steps.get(path) ?? [];
    const listed = Object.hasOwn(waiting, path);
    if (ranBy.length > 1) errors.push(`${path} runs in more than one step: ${ranBy.join(", ")}`);
    if (ranBy.length === 0 && !listed) {
      errors.push(`${path} belongs to no step of the workflow: add it to a test:e2e script that runs there, or to WAITING_SPECS with what it waits for`);
    }
    if (ranBy.length > 0 && listed) errors.push(`${path} runs in ${ranBy.join(", ")}: take it off WAITING_SPECS`);
    if (ranBy.length > 0 && specTests(spec).every(({ waits }) => waits === "always")) {
      errors.push(`${path} is in ${ranBy.join(", ")}, where every test of it is skipped: list it in WAITING_SPECS`);
    }
  }
  for (const spec of steps.keys()) if (!paths.has(spec)) errors.push(`${steps.get(spec)!.join(", ")} names ${spec}, which does not exist`);
  for (const spec of Object.keys(waiting)) if (!paths.has(spec)) errors.push(`WAITING_SPECS names ${spec}, which does not exist`);
  return errors;
}

/** One line for each test no pull request runs, or runs only in part. */
export function waitingTests(specs: readonly GateFile[], waiting: Readonly<Record<string, string>> = WAITING_SPECS): string[] {
  return specs.flatMap((spec) => {
    const listed = Object.hasOwn(waiting, spec.path);
    return specTests(spec)
      .filter(({ waits }) => listed || waits !== "never")
      .map(({ title, waits }) => `${spec.path}: ${title}${!listed && waits === "sometimes" ? " (some cases)" : ""}`);
  });
}
