/**
 * Dead-code gate: finds modules nothing can reach and exports nothing uses.
 *
 * A module is dead when no page, route, npm command or other script reaches it
 * outside the tests. An export is dead when no other file imports it and its
 * own file never mentions it again. An `export` keyword on something used only
 * inside its file is untidy, not dead, and is not reported.
 */
import { isNextEntry, isTestFile, reachableModules, type ModuleGraph } from "./module-graph";

export interface DeadCode {
  modules: string[];
  /** `path#name` */
  exports: string[];
}

export interface DeadCodeBaseline {
  /** Unreachable module -> why it stays. */
  modules: Record<string, string>;
  exports: string[];
  /** Component that only /design-system shows -> the page that waits for it. */
  waiting?: Record<string, string>;
}

const GALLERY = "src/app/design-system/";

/**
 * Components that no page uses and only /design-system imports. An entry in the
 * registry is a promise of a user, not one.
 */
export function onlyInGallery(graph: ModuleGraph, npmScripts: Readonly<Record<string, string>>): string[] {
  const pages: ModuleGraph = new Map([...graph].map(([file, node]) => [file, file.startsWith(GALLERY) ? { ...node, imports: new Map(), namedFiles: [] } : node]));
  const dead = new Set(findDeadCode(graph, npmScripts).modules);
  return findDeadCode(pages, npmScripts).modules.filter((file) => file.startsWith("src/components/") && !dead.has(file));
}

export interface DeadCodeComparison {
  /** Dead code that the baseline does not know: the gate fails. */
  added: DeadCode;
  /** Baseline entries that are no longer dead: delete them from the file. */
  resolved: DeadCode;
}

export function findDeadCode(
  graph: ModuleGraph,
  npmScripts: Readonly<Record<string, string>>,
): DeadCode {
  const commands = Object.values(npmScripts).join("\n");
  const entries = [...graph.keys()].filter(
    (file) =>
      isNextEntry(file) ||
      // Playwright loads every file under e2e/ through its own configuration.
      file.startsWith("e2e/") ||
      (file.startsWith("scripts/") && commands.includes(file)),
  );
  // A script that starts another one names it in a string instead of importing it.
  let reached = reachableModules(graph, entries);
  for (;;) {
    const started = [...reached]
      .filter((file) => file.startsWith("scripts/"))
      .flatMap((file) => graph.get(file)!.namedFiles)
      .filter((file) => file.startsWith("scripts/") && !reached.has(file));
    if (started.length === 0) break;
    reached = reachableModules(graph, [...reached, ...started]);
  }

  const used = new Map<string, Set<string>>();
  const markUsed = (target: string, names: Iterable<string>) => {
    const known = used.get(target) ?? new Set<string>();
    for (const name of names) known.add(name);
    used.set(target, known);
  };
  for (const node of graph.values()) {
    for (const [target, names] of node.imports) markUsed(target, names);
    // Node loads a file given by name, such as a test reporter, by its default export.
    for (const target of node.namedFiles) markUsed(target, ["default"]);
  }

  const modules: string[] = [];
  const exports: string[] = [];
  for (const [file, node] of graph) {
    if (isTestFile(file) || isNextEntry(file)) continue;
    if (!reached.has(file)) {
      // Fixtures and guards that only tests load are part of the tests.
      if (!isTestSupport(file)) modules.push(file);
      continue;
    }
    const names = used.get(file);
    if (names?.has("*")) continue;
    for (const { name, usedInFile } of node.exports) {
      if (!usedInFile && !names?.has(name)) exports.push(`${file}#${name}`);
    }
  }
  return { modules: modules.sort(), exports: exports.sort() };
}

function isTestSupport(file: string): boolean {
  return /(?:fixture|test-support|testing)/.test(file);
}

export function compareDeadCode(found: DeadCode, baseline: DeadCodeBaseline): DeadCodeComparison {
  const known = { modules: Object.keys(baseline.modules), exports: baseline.exports };
  const without = (left: readonly string[], right: readonly string[]) => {
    const skip = new Set(right);
    return left.filter((entry) => !skip.has(entry));
  };
  return {
    added: {
      modules: without(found.modules, known.modules),
      exports: without(found.exports, known.exports),
    },
    resolved: {
      modules: without(known.modules, found.modules),
      exports: without(known.exports, found.exports),
    },
  };
}
