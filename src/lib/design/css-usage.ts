/**
 * Which stylesheet rules can reach a reader, and which routes load them.
 *
 * The analysis walks the static import graph from every App Router entry file
 * and compares the class names each stylesheet defines with the string
 * literals reachable code contains. It answers four questions:
 *
 *   - unused:     a class no code names, so its rules can be deleted;
 *   - misplaced:  a class whose only users are outside the routes that load
 *                 the stylesheet (quarantined research CSS in a live bundle);
 *   - uncovered:  a class a route names that is defined only in stylesheets
 *                 that route never loads (the page would render unstyled);
 *   - undefined:  a class written in a `className` that no stylesheet names. A
 *                 name that reaches `className` through a variable is not seen.
 *
 * `scripts/validate-css-usage.ts` runs it as a gate.
 */
import path from "node:path";
import postcss, { type Root, type Rule } from "postcss";
import ts from "typescript";

export interface SourceTree {
  /** Repo-relative POSIX paths of every file the analysis may read. */
  files: readonly string[];
  read: (file: string) => string;
}

export interface CssUsageReport {
  unused: ClassFinding[];
  misplaced: ClassFinding[];
  uncovered: { entry: string; className: string; definedIn: string[] }[];
  undefined: { file: string; className: string }[];
  /** Stylesheets each App Router entry loads, ancestors' layouts included. */
  sheetsByEntry: Map<string, Set<string>>;
}

export interface ClassFinding {
  stylesheet: string;
  className: string;
}

const ENTRY_RE =
  /^src\/app\/(?:.*\/)?(?:page|layout|template|loading|error|not-found|global-error|default)\.tsx$/;
const TEST_RE = /\.(?:test|spec)\.tsx?$|\/__tests__\/|\/__fixtures__\//;
const CLASS_RE = /\.(-?[A-Za-z_][\w-]*)/g;
const WORD_RE = /-?[A-Za-z_][\w-]*/g;
/** `name-` or `name--rank` right before an interpolation. */
const STEM_RE = /([A-Za-z_][\w-]*[-_][\w-]*)$/;
/** `__part` or `--state` right after an interpolation. */
const TAIL_RE = /^([-_][\w-]*[A-Za-z][\w-]*)/;

/**
 * Template prefixes that build ids, keys, or file names, never class names.
 * Without this list every `.country-*` rule would look alive forever.
 */
const NON_CLASS_PREFIXES = new Set(["country-", "party-", "civica-", "constitution-", "post-"]);

/** The class names a selector requires, ignoring those inside `:not()`. */
export function selectorClasses(selector: string): string[] {
  const positive = selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, "");
  return [...positive.matchAll(CLASS_RE)].map((match) => match[1]);
}

function isKeyframeStep(rule: Rule): boolean {
  const parent = rule.parent;
  return parent?.type === "atrule" && /keyframes$/i.test((parent as { name?: string }).name ?? "");
}

export function walkStyleRules(root: Root, visit: (rule: Rule) => void): void {
  root.walkRules((rule) => {
    if (!isKeyframeStep(rule)) visit(rule);
  });
}

interface ModuleFacts {
  imports: string[];
  words: Set<string>;
  /** Words from literals that read as a class list rather than prose. */
  classWords: Set<string>;
  /** Whole class names written inside a `className`. */
  written: Set<string>;
  /** Text before an interpolation: `rank` in `role--rank${n}`. */
  prefixes: Set<string>;
  /** Text after an interpolation: `--open` in `${base}--open`. */
  suffixes: Set<string>;
}

/** The whole names in a `className` value. One that touches an interpolation is only a part. */
function writtenClasses(value: ts.Node): string[] {
  if (ts.isStringLiteralLike(value)) return value.text.split(/\s+/).filter(Boolean);
  if (ts.isTemplateExpression(value)) {
    const parts = [value.head.text, ...value.templateSpans.map((span) => span.literal.text)];
    return [
      ...parts.flatMap((part, index) => {
        const words = part.split(/\s+/);
        if (index > 0) words.shift();
        if (index < parts.length - 1) words.pop();
        return words.filter(Boolean);
      }),
      ...value.templateSpans.flatMap((span) => writtenClasses(span.expression)),
    ];
  }
  if (ts.isConditionalExpression(value)) return [value.whenTrue, value.whenFalse].flatMap(writtenClasses);
  if (ts.isBinaryExpression(value)) {
    const { kind } = value.operatorToken;
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken) return writtenClasses(value.right);
    return kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken ? [value.left, value.right].flatMap(writtenClasses) : [];
  }
  // [a, open && "b"].filter(Boolean).join(" ")
  if (ts.isCallExpression(value)) return ts.isPropertyAccessExpression(value.expression) ? writtenClasses(value.expression.expression) : [];
  if (ts.isArrayLiteralExpression(value)) return value.elements.flatMap(writtenClasses);
  return ts.isParenthesizedExpression(value) || (ts.isJsxExpression(value) && value.expression) ? writtenClasses(value.expression!) : [];
}

/** Imports plus every word a string literal or template in the module holds. */
export function readModuleFacts(file: string, text: string): ModuleFacts {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    false,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const facts: ModuleFacts = { imports: [], words: new Set(), classWords: new Set(), written: new Set(), prefixes: new Set(), suffixes: new Set() };
  const addWords = (value: string) => {
    for (const match of value.matchAll(WORD_RE)) facts.words.add(match[0]);
    const tokens = value.split(/\s+/).filter(Boolean);
    if (file.endsWith(".tsx") && tokens.every((token) => /^-?[a-z_][\w-]*$/.test(token))) {
      for (const token of tokens) facts.classWords.add(token);
    }
  };
  const visit = (node: ts.Node): void => {
    // className, and triggerClassName and the like, which hand one on.
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && /^className$|ClassName$/.test(node.name.text) && node.initializer) {
      for (const name of writtenClasses(node.initializer)) facts.written.add(name);
    }
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const typeOnly = ts.isImportDeclaration(node)
        ? node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword
        : node.isTypeOnly;
      if (!typeOnly) facts.imports.push(node.moduleSpecifier.text);
      return;
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      facts.imports.push(node.arguments[0].text);
    }
    if (ts.isStringLiteralLike(node)) {
      addWords(node.text);
    } else if (ts.isTemplateExpression(node)) {
      const literals = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
      literals.forEach((literal, index) => {
        addWords(literal);
        const stem = index < literals.length - 1 ? STEM_RE.exec(literal) : null;
        if (stem) facts.prefixes.add(stem[1]);
        const tail = index > 0 ? TAIL_RE.exec(literal) : null;
        if (tail) facts.suffixes.add(tail[1]);
      });
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.PlusToken
    ) {
      const stem = ts.isStringLiteralLike(node.left) ? STEM_RE.exec(node.left.text) : null;
      if (stem) facts.prefixes.add(stem[1]);
      const tail = ts.isStringLiteralLike(node.right) ? TAIL_RE.exec(node.right.text) : null;
      if (tail) facts.suffixes.add(tail[1]);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return facts;
}

function resolveImport(from: string, specifier: string, known: ReadonlySet<string>): string | null {
  const base = specifier.startsWith("@/")
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith(".")
      ? path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier))
      : null;
  if (!base) return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((candidate) => known.has(candidate)) ?? null;
}

/** Layouts, and the root not-found page, wrap every entry at or below them. */
function wrappers(entry: string, entries: readonly string[]): string[] {
  const directory = path.posix.dirname(entry);
  return entries.filter((candidate) => {
    const name = path.posix.basename(candidate);
    if (name !== "layout.tsx" && name !== "template.tsx" && candidate !== "src/app/not-found.tsx") {
      return false;
    }
    const scope = path.posix.dirname(candidate);
    return directory === scope || directory.startsWith(`${scope}/`);
  });
}

export function analyzeCssUsage(tree: SourceTree): CssUsageReport {
  const known = new Set(tree.files);
  const modules = tree.files.filter((file) => /^src\/.*\.tsx?$/.test(file) && !TEST_RE.test(file));
  const sheets = tree.files.filter((file) => /^src\/.*\.css$/.test(file) && !file.endsWith(".module.css"));

  const facts = new Map(modules.map((file) => [file, readModuleFacts(file, tree.read(file))]));
  const sheetRoots = new Map(sheets.map((file) => [file, postcss.parse(tree.read(file), { from: file })]));

  const edges = new Map<string, string[]>();
  for (const [file, { imports }] of facts) {
    edges.set(file, imports.flatMap((specifier) => resolveImport(file, specifier, known) ?? []));
  }
  for (const [file, root] of sheetRoots) {
    const targets: string[] = [];
    root.walkAtRules("import", (rule) => {
      const specifier = /^(?:url\()?["']([^"']+)["']/.exec(rule.params)?.[1];
      const target = specifier ? resolveImport(file, specifier, known) : null;
      if (target) targets.push(target);
    });
    edges.set(file, targets);
  }
  const closure = (start: string): Set<string> => {
    const seen = new Set([start]);
    const queue = [start];
    for (let file = queue.pop(); file; file = queue.pop()) {
      for (const next of edges.get(file) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen;
  };

  // Words from authored content reach pages through the filesystem.
  const contentWords = new Set<string>();
  for (const file of tree.files) {
    if (!/^content\/.*\.(?:mdx?|json)$/.test(file)) continue;
    for (const match of tree.read(file).matchAll(WORD_RE)) contentWords.add(match[0]);
  }
  const namesClass = (files: Iterable<string>, className: string): boolean => {
    if (contentWords.has(className)) return true;
    for (const file of files) {
      const known = facts.get(file);
      if (!known) continue;
      if (known.words.has(className)) return true;
      for (const prefix of known.prefixes) {
        if (NON_CLASS_PREFIXES.has(prefix) || !className.startsWith(prefix)) continue;
        // `rank${n}` continues a word; `panel${open ? " is-open" : ""}` does not
        // keep `.panel-header` alive.
        if (/[-_]$/.test(prefix) || /^\w/.test(className.slice(prefix.length))) return true;
      }
      for (const suffix of known.suffixes) {
        if (className.endsWith(suffix) && known.words.has(className.slice(0, -suffix.length))) return true;
      }
    }
    return false;
  };

  const entries = modules.filter((file) => ENTRY_RE.test(file));
  const entryClosure = new Map(entries.map((entry) => [entry, closure(entry)]));
  const sheetsByEntry = new Map<string, Set<string>>();
  const loadersBySheet = new Map<string, Set<string>>();
  for (const entry of entries) {
    const loaded = new Set<string>();
    for (const scope of new Set([entry, ...wrappers(entry, entries)])) {
      for (const file of entryClosure.get(scope)!) if (sheetRoots.has(file)) loaded.add(file);
    }
    sheetsByEntry.set(entry, loaded);
    for (const sheet of loaded) {
      const reach = loadersBySheet.get(sheet) ?? new Set<string>();
      for (const file of entryClosure.get(entry)!) reach.add(file);
      loadersBySheet.set(sheet, reach);
    }
  }

  const definedIn = new Map<string, Set<string>>();
  for (const [sheet, root] of sheetRoots) {
    walkStyleRules(root, (rule) => {
      for (const className of selectorClasses(rule.selector)) {
        const owners = definedIn.get(className) ?? new Set<string>();
        definedIn.set(className, owners.add(sheet));
      }
    });
  }

  const unused: ClassFinding[] = [];
  const misplaced: ClassFinding[] = [];
  for (const [className, owners] of definedIn) {
    const alive = namesClass(facts.keys(), className);
    for (const stylesheet of owners) {
      if (!alive) unused.push({ stylesheet, className });
      else if (loadersBySheet.has(stylesheet) && !namesClass(loadersBySheet.get(stylesheet)!, className)) {
        misplaced.push({ stylesheet, className });
      }
    }
  }

  const uncovered: CssUsageReport["uncovered"] = [];
  for (const entry of entries) {
    const loaded = sheetsByEntry.get(entry)!;
    const reported = new Set<string>();
    for (const file of entryClosure.get(entry)!) {
      for (const word of facts.get(file)?.classWords ?? []) {
        // Single plain words ("meta", "active") are too often ordinary strings.
        if (reported.has(word) || !/[-_]/.test(word)) continue;
        const owners = definedIn.get(word);
        if (!owners || [...owners].some((sheet) => loaded.has(sheet))) continue;
        reported.add(word);
        uncovered.push({ entry, className: word, definedIn: [...owners] });
      }
    }
  }

  // Any mention in a selector counts here, also inside :not() and :has().
  const named = new Set<string>();
  for (const root of sheetRoots.values()) {
    walkStyleRules(root, (rule) => {
      for (const match of rule.selector.matchAll(CLASS_RE)) named.add(match[1]);
    });
  }
  const undefinedClasses = [...facts].flatMap(([file, { written }]) =>
    [...written].filter((className) => !named.has(className)).map((className) => ({ file, className })),
  );
  return { unused, misplaced, uncovered, undefined: undefinedClasses, sheetsByEntry };
}

/**
 * Deletes every selector that needs an unused class, then the rules, at-rules,
 * and comments left with nothing to describe. Returns the new stylesheet.
 */
export function pruneClasses(css: string, dead: ReadonlySet<string>): string {
  const root = postcss.parse(css);
  const removeWithNote = (node: postcss.ChildNode): void => {
    const previous = node.prev();
    const next = node.next();
    // A comment directly above a rule documents that rule, unless it is a
    // section banner or another surviving rule sits right below it.
    if (previous?.type === "comment" && !/[=─-]{6,}/.test(previous.text) && (!next || next.type !== "rule" || (next.raws.before ?? "").includes("\n\n"))) {
      previous.remove();
    }
    node.remove();
  };
  walkStyleRules(root, (rule) => {
    const kept = rule.selectors.filter((selector) => !selectorClasses(selector).some((name) => dead.has(name)));
    if (kept.length === 0) {
      let container = rule.parent;
      removeWithNote(rule);
      while (container && container.type === "atrule" && !(container as postcss.AtRule).nodes?.some((node) => node.type !== "comment")) {
        const parent = container.parent;
        removeWithNote(container as postcss.AtRule);
        container = parent as typeof container;
      }
    } else if (kept.length < rule.selectors.length) {
      rule.selector = kept.join(",\n");
    }
  });
  return root.toString();
}
