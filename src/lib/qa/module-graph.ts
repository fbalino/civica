/**
 * The import graph of the repository's own TypeScript and JavaScript, read
 * with the installed compiler. Offline, about a second, no dependency.
 * Used by the dead-code gate and by the publisher-attribution scan, which both
 * need to know what the running site can actually reach.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";

export interface ModuleExport {
  name: string;
  /** False when nothing else in the same file mentions the name. */
  usedInFile: boolean;
}

export interface HandedOn {
  /** The name it goes by here; "*" for `export * from`. */
  as: string;
  target: string;
  name: string;
}

export interface ModuleNode {
  /** Imported file -> the names used here; "*" means any name may be used, and none that they are only handed on. */
  imports: ReadonlyMap<string, ReadonlySet<string>>;
  /** Names it hands on, as an index file does. */
  handsOn: readonly HandedOn[];
  exports: readonly ModuleExport[];
  /** Repository paths written as string literals, such as a spawned script. */
  namedFiles: readonly string[];
}

export type ModuleGraph = ReadonlyMap<string, ModuleNode>;

const CODE_ROOTS = ["src", "scripts", "e2e"];
const CODE_FILE = /\.(?:ts|tsx|mts|mjs|cjs|js)$/;
const RESOLVE_SUFFIXES = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.tsx"];

/** Files Next.js loads by name, so nothing in the repository imports them. */
const NEXT_ENTRY =
  /^src\/(?:app\/(?:.*\/)?(?:page|layout|route|error|global-error|not-found|loading|template|default|sitemap|robots|manifest|icon|apple-icon|opengraph-image|twitter-image)\.tsx?|proxy\.ts|instrumentation(?:-client)?\.ts)$/;

export function isNextEntry(file: string): boolean {
  return NEXT_ENTRY.test(file) || /^[^/]+\.(?:ts|mts|mjs|js)$/.test(file);
}

export function isTestFile(file: string): boolean {
  return /\.(?:test|spec)\.tsx?$/.test(file) || file.includes("/__tests__/") || file.startsWith("e2e/");
}

/** Source files plus root configuration. Reads the disk: Vercel has no .git. */
export function listCodeFiles(root: string): string[] {
  const inRoots = CODE_ROOTS.filter((folder) => existsSync(path.join(root, folder))).flatMap(
    (folder) =>
      readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" }).map((file) =>
        path.posix.join(folder, file.split(path.sep).join("/")),
      ),
  );
  return [...readdirSync(root), ...inRoots]
    .filter((file) => CODE_FILE.test(file) && !file.endsWith(".d.ts"))
    .filter((file) => !/(?:^|\/)(?:node_modules|\.venv)\//.test(file))
    .sort();
}

export function buildModuleGraph(sources: ReadonlyMap<string, string>): ModuleGraph {
  const resolve = (from: string, specifier: string): string | null => {
    const base = specifier.startsWith("@/")
      ? `src/${specifier.slice(2)}`
      : specifier.startsWith(".")
        ? path.posix.join(path.posix.dirname(from), specifier)
        : null;
    if (base === null) return null;
    for (const suffix of RESOLVE_SUFFIXES) {
      if (sources.has(base + suffix)) return base + suffix;
    }
    return null;
  };

  const graph = new Map<string, ModuleNode>();
  for (const [file, source] of sources) {
    graph.set(file, readModule(file, source, resolve, sources));
  }
  return graph;
}

export function readModuleGraph(root: string): ModuleGraph {
  return buildModuleGraph(
    new Map(listCodeFiles(root).map((file) => [file, readFileSync(path.join(root, file), "utf8")])),
  );
}

function readModule(
  file: string,
  source: string,
  resolve: (from: string, specifier: string) => string | null,
  sources: ReadonlyMap<string, string>,
): ModuleNode {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const imports = new Map<string, Set<string>>();
  const exported: string[] = [];
  const handsOn: HandedOn[] = [];
  const mentions = new Map<string, number>();
  const namedFiles = new Set<string>();

  const recordUse = (specifier: string, names: readonly string[]) => {
    const target = resolve(file, specifier);
    if (!target) return;
    const known = imports.get(target) ?? new Set<string>();
    names.forEach((name) => known.add(name));
    imports.set(target, known);
  };

  for (const statement of tree.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const clause = statement.importClause;
      const bindings = clause?.namedBindings;
      recordUse(statement.moduleSpecifier.text, [
        ...(clause?.name ? ["default"] : []),
        ...(bindings && ts.isNamespaceImport(bindings) ? ["*"] : []),
        ...(bindings && ts.isNamedImports(bindings)
          ? bindings.elements.map((element) => (element.propertyName ?? element.name).text)
          : []),
      ]);
    } else if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;
      const named = clause && ts.isNamedExports(clause) ? clause.elements : [];
      exported.push(...named.map((element) => element.name.text));
      if (statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
        // Reached, but handing on is not using.
        recordUse(statement.moduleSpecifier.text, []);
        const target = resolve(file, statement.moduleSpecifier.text);
        if (target) {
          // `export * as name` hands on everything under one name.
          const all = clause && ts.isNamespaceExport(clause) ? clause.name.text : "*";
          handsOn.push(...(named.length > 0 ? named.map((element) => ({ as: element.name.text, target, name: (element.propertyName ?? element.name).text })) : [{ as: all, target, name: "*" }]));
        }
      }
    } else if (ts.isExportAssignment(statement)) {
      exported.push("default");
    } else if (
      ts.canHaveModifiers(statement) &&
      ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      const isDefault = ts
        .getModifiers(statement)!
        .some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword);
      if (ts.isVariableStatement(statement)) {
        for (const { name } of statement.declarationList.declarations) {
          if (ts.isIdentifier(name)) exported.push(name.text);
          else {
            for (const element of name.elements) {
              if (ts.isBindingElement(element) && ts.isIdentifier(element.name)) {
                exported.push(element.name.text);
              }
            }
          }
        }
      } else {
        const name = (statement as ts.DeclarationStatement).name?.getText(tree);
        exported.push(isDefault ? "default" : name!);
      }
    }
  }

  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node)) mentions.set(node.text, (mentions.get(node.text) ?? 0) + 1);
    if (ts.isStringLiteralLike(node)) {
      // Also as the value of a flag: "--test-reporter=./scripts/reporter.ts".
      const named = node.text.replace(/^--[\w-]+=/, "").replace(/^\.\//, "");
      if (sources.has(named)) namedFiles.add(named);
    }
    if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword || callee.getText(tree) === "require") {
        recordUse(node.arguments[0].text, ["*"]);
      }
    }
    // typeof import("./module") and import("./module").Name
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const literal = node.argument.literal;
      if (ts.isStringLiteral(literal)) recordUse(literal.text, [node.qualifier?.getText(tree) ?? "*"]);
    }
    // new URL("./module.ts", import.meta.url), loaded in a child process
    if (
      ts.isNewExpression(node) &&
      node.expression.getText(tree) === "URL" &&
      node.arguments?.[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      recordUse(node.arguments[0].text, ["*"]);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);

  return {
    imports,
    handsOn,
    exports: exported.map((name) => ({ name, usedInFile: (mentions.get(name) ?? 0) > 1 })),
    namedFiles: [...namedFiles],
  };
}

/**
 * What is used of each module: the names that `files` import, followed through
 * index files to the module that defines them. "*" means any name may be used.
 */
export function usedNames(graph: ModuleGraph, files: Iterable<string>): Map<string, Set<string>> {
  const used = new Map<string, Set<string>>();
  const mark = (file: string, name: string) => {
    const names = used.get(file) ?? new Set<string>();
    if (names.has(name)) return;
    used.set(file, names.add(name));
    for (const { as, target, name: own } of graph.get(file)?.handsOn ?? []) {
      if (name === "*" || as === name) mark(target, own);
      // `export *` does not say which file has the name.
      else if (as === "*") mark(target, name);
    }
  };
  for (const file of files) {
    const node = graph.get(file);
    if (!node) continue;
    for (const [target, names] of node.imports) for (const name of names) mark(target, name);
    // Node loads a file given by name, such as a test reporter, by its default export.
    for (const target of node.namedFiles) mark(target, "default");
  }
  return used;
}

/** Every module reached from `entries` by following imports. */
export function reachableModules(graph: ModuleGraph, entries: Iterable<string>): Set<string> {
  const reached = new Set<string>();
  const queue = [...entries].filter((entry) => graph.has(entry));
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (reached.has(file)) continue;
    reached.add(file);
    queue.push(...graph.get(file)!.imports.keys());
  }
  return reached;
}

/** Modules the running site can load. */
export function siteModules(graph: ModuleGraph): Set<string> {
  return reachableModules(graph, [...graph.keys()].filter(isNextEntry));
}
