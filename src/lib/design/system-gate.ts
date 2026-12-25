/**
 * The design-system gate: every part of the interface exists once, is shown on
 * `/design-system`, and charts come from the kit.
 *
 * Findings carry a rule id. `scripts/validate-design-system.ts` compares counts
 * per rule and file with a baseline that can only go down, so what predates the
 * system is a list of work, and nothing can be added to it.
 */
import path from "node:path";
import postcss, { type Rule } from "postcss";
import ts from "typescript";

import type { Finding, GateFile } from "./ratchet";
import { readRegistry } from "./registry-source";
import { isFunctionNode, LocalNames, returnedExpressions } from "./token-gate";

export const SYSTEM_RULES = {
  "unregistered": "This component is shared, but /design-system does not show it. Add an entry in src/app/design-system/registry, or keep it private to its folder.",
  "registry-entry": "This entry does not match the source. Its file must export the name, and it needs an example or `seenAt`.",
  "chart-outside-kit": "A drawing made from data belongs in src/components/charts. Use a form of the kit, or add one.",
  "hand-made": "This element exists as a shared component. Use that.",
  "plain-button": "A bare <button> makes its own look and states. Use Button, Toggle, or the control it stands for, or move it into a shared component.",
  "duplicate-class": "This class makes again what a shared component already is. Use the component.",
  "duplicate-name": "Two files export a component with this name. Keep one.",
  "copied-style": "The same block of declarations stands in two stylesheets. Give it one class or one component.",
} as const;

export type SystemRule = keyof typeof SYSTEM_RULES;
export type SystemFinding = Finding<SystemRule>;

const TEST_FILE = /\.(?:test|spec)\.tsx?$|\/__tests__\/|\/__fixtures__\//;
const COMPONENTS = "src/components/";
const KIT = "src/components/charts/";
const DESIGN_SYSTEM = "src/app/design-system/";

/** Folders whose components are parts of the system. The empty name is src/components itself. */
const SYSTEM_FOLDERS = new Set(["", "almanac", "charts", "cite", "content", "country", "editorial", "provenance", "sources"]);

/** Shared components that `/design-system` leaves out, each with its reason. */
export const NOT_SHOWN: Readonly<Record<string, string>> = {
  AnalyticsConsentProvider: "Holds state and draws nothing.",
  ThemeProvider: "Holds state and draws nothing.",
  ThemeScript: "Sets the theme before the first paint and draws nothing.",
  SourceDotNavigation: "Moves the focus between source dots and draws nothing.",
  ThemedDecorativeImage: "The two pictures inside a Plate or a card, one for each theme.",
  SourceKey: "Drawn inside SourceCard, and shown there.",
  SourceLanes: "Drawn inside SourceCard, and shown there.",
  OffScale: "Drawn inside SourceComparison, and shown there.",
  SourceRows: "Drawn inside SourceComparison, and shown there.",
  TableScroll: "The frame of DataTable and Table, and shown there.",
  CivicaDataSections: "The sections of one page.",
  CountryEvidenceCoverage: "One section of one page.",
  ConstitutionReader: "One constitution in full, on the two pages that show one.",
};

/* ── What a page may not write itself ───────────────────────────── */

/** Element, role, or class, and the component to use instead. */
export const INSTEAD: Readonly<Record<string, string>> = {
  select: "Select",
  textarea: "TextArea",
  "input checkbox": "Checkbox",
  "input radio": "Radio or SegmentedControl",
  "input search": "SearchField or CountrySearchCombobox",
  table: "DataTable or Table",
  details: "Disclosure",
  dialog: "Sheet",
  progress: "a form of the chart kit",
  meter: "SeatMeter or another form of the chart kit",
  "role button": "Button or Toggle",
  "role table": "DataTable or Table",
  "role grid": "DataTable or Table",
  "role dialog": "Popover or Sheet",
  "role alertdialog": "Sheet",
  "role tablist": "Tabs",
  "role listbox": "Select, MultiSelect, or CountrySearchCombobox",
  "role combobox": "CountrySearchCombobox",
  "role menu": "Popover, or links in a list",
  "role radiogroup": "SegmentedControl or FieldGroup",
  "role switch": "Toggle or Checkbox",
  "role tooltip": "Tooltip or InfoTip",
  btn: "Button",
  popover: "Popover",
};

/** Hand-made on purpose. Each needs its reason, and leaves this list when the element does. */
export const HAND_MADE: Readonly<Record<string, string>> = {
  "src/components/CountrySearchCombobox.tsx: role listbox": "It is the combobox.",
  "src/components/CountrySearchCombobox.tsx: role combobox": "It is the combobox.",
  "src/components/CountrySearchCombobox.tsx: input search": "It is the combobox.",
  "src/components/MobileNav.tsx: details": "Groups of the phone menu, styled with the menu.",
  "src/components/analytics/CookieConsentBanner.tsx: role dialog": "A bar that stays until the reader answers and never takes the focus.",
  "src/components/sources/SourceComparison.tsx: details": "A row of the comparison table that opens in place.",
  "src/components/sources/SourceCardBody.tsx: details": "The full trace inside a source card, fetched when opened.",
  "src/components/almanac/AlmanacRow.tsx: table": "The Factbook's own small tables, inside a row of the almanac.",
  "src/components/charts/inline/AgeBars.tsx: table": "A drawing whose cells are its bars.",
};

/** Files with more than one element behind the same reason. */
const TIMES: Readonly<Record<string, number>> = {
  "src/components/sources/SourceComparison.tsx: details": 2,
};

/** The last word of a class that names something the system already has. */
const PRIMITIVE_CLASS: Readonly<Record<string, string>> = {
  accordion: "Disclosure",
  alert: "Notice",
  axis: "the chart kit",
  badge: "Tag",
  banner: "Notice",
  breadcrumb: "Breadcrumbs",
  breadcrumbs: "Breadcrumbs",
  btn: "Button",
  button: "Button",
  callout: "Notice or Note",
  chip: "Tag or Toggle",
  chips: "Tag or Toggle",
  dialog: "Sheet",
  drawer: "Sheet",
  dropdown: "Select or Popover",
  eyebrow: "nothing: no label stands above a title",
  kicker: "nothing: no label stands above a title",
  legend: "Legend in the chart kit",
  lightbox: "Sheet",
  modal: "Sheet",
  pager: "Pagination",
  pagination: "Pagination",
  pill: "Tag or Toggle",
  popover: "Popover",
  select: "Select",
  skeleton: "Skeleton",
  spinner: "Button with busy",
  swatch: "Legend in the chart kit, or ClassMark",
  table: "DataTable or Table",
  tabs: "Tabs",
  tick: "the chart kit",
  toast: "Notice with live",
  toggle: "Toggle",
  tooltip: "Tooltip",
};

/** Shared stylesheets and the parts that own such a class. */
const OWNS_PRIMITIVES = [/^src\/app\/styles\/[^/]+\.css$/, /^src\/components\/(?:charts|editorial)\//];

/* ── Reading the source ─────────────────────────────────────────── */

interface Module {
  path: string;
  source: ts.SourceFile;
  /** Components it defines and exports. */
  components: Map<string, number>;
  /** The component it exports as default. */
  main?: string;
  /** `export { A } from "./A"`, by exported name. */
  reexports: Map<string, { from: string; name: string }>;
  imports: { from: string; name: string }[];
}

function resolve(from: string, specifier: string, known: ReadonlySet<string>): string | null {
  const base = specifier.startsWith("@/")
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith(".")
      ? path.posix.join(path.posix.dirname(from), specifier)
      : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((candidate) => known.has(candidate)) ?? null;
}

const isExported = (node: ts.HasModifiers) => ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
const isComponentName = (name: string) => /^[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*$/.test(name);

function readModule(file: GateFile, known: ReadonlySet<string>): Module {
  const source = ts.createSourceFile(file.path, file.text, ts.ScriptTarget.Latest, true, file.path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const mod: Module = { path: file.path, source, components: new Map(), reexports: new Map(), imports: [] };
  const line = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = resolve(file.path, statement.moduleSpecifier.text, known);
      const bindings = statement.importClause;
      if (!from || !bindings) continue;
      if (bindings.name) mod.imports.push({ from, name: "default" });
      if (bindings.namedBindings && ts.isNamedImports(bindings.namedBindings)) {
        for (const element of bindings.namedBindings.elements) mod.imports.push({ from, name: (element.propertyName ?? element.name).text });
      }
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = resolve(file.path, statement.moduleSpecifier.text, known);
      if (!from || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) continue;
      for (const element of statement.exportClause.elements) {
        if (!element.isTypeOnly) mod.reexports.set(element.name.text, { from, name: (element.propertyName ?? element.name).text });
      }
    } else if (ts.isExportAssignment(statement)) {
      // `export default Name`, or wrapped: `export default memo(Name)`.
      const name = statement.expression.getText(source).match(/\b[A-Z]\w*[a-z]\w*\b/)?.[0];
      if (name && isComponentName(name)) {
        mod.main = name;
        mod.components.set(name, line(statement));
      }
    } else if (ts.isFunctionDeclaration(statement) && statement.name && isExported(statement) && isComponentName(statement.name.text)) {
      mod.components.set(statement.name.text, line(statement));
      if (ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)) mod.main = statement.name.text;
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const { name, initializer } of statement.declarationList.declarations) {
        if (!ts.isIdentifier(name) || !isComponentName(name.text) || !initializer) continue;
        if (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer) || (ts.isCallExpression(initializer) && /^(?:React\.)?(?:memo|forwardRef|dynamic|lazy)$/.test(initializer.expression.getText(source)))) {
          mod.components.set(name.text, line(statement));
        }
      }
    }
  }
  if (!file.path.endsWith(".tsx")) mod.components.clear();
  // `const X = dynamic(() => import("./Y").then((m) => m.Y))` uses Y.
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      const from = resolve(file.path, node.arguments[0].text, known);
      const chain = node.parent.parent?.getText(source) ?? "";
      if (from) for (const match of chain.matchAll(/\b(?:\w+\.|\{\s*|default:\s*\w+\.)([A-Z]\w+)/g)) mod.imports.push({ from, name: match[1] });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return mod;
}

/** Where a component's neighbours live: the kit is one area, any other folder its own. */
function areaOf(file: string): string {
  if (file.startsWith(KIT)) return KIT;
  if (file.startsWith(COMPONENTS)) return path.posix.dirname(file);
  // Route groups are not part of the address.
  const [first = ""] = file.replace(/^src\/app\//, "").split("/").filter((segment) => !segment.startsWith("("));
  return `src/app/${first.includes(".") ? "" : first}`;
}

const folderOf = (file: string) => {
  const [first, ...rest] = file.slice(COMPONENTS.length).split("/");
  return rest.length === 0 ? "" : first;
};

/* ── Rules ──────────────────────────────────────────────────────── */

function checkRegistry(files: readonly GateFile[], modules: ReadonlyMap<string, Module>, findings: SystemFinding[]): void {
  const entries = readRegistry(files);
  const registered = new Set<string>();
  const names = new Set<string>();
  const texts = new Map(files.map(({ path: file, text }) => [file, text]));
  for (const { name, file, covers, shown, at } of entries) {
    const wrong = (sample: string) => findings.push({ rule: "registry-entry", ...at, sample });
    if (names.has(name)) wrong(`${name} is registered twice`);
    names.add(name);
    if (!shown) wrong(`${name} has no example`);
    if (!texts.has(file)) {
      wrong(`${name}: ${file} does not exist`);
      continue;
    }
    // A class, such as icon-button, is registered with its stylesheet.
    for (const part of [name, ...covers]) {
      if (isComponentName(part) && file.endsWith(".tsx") && !modules.get(file)?.components.has(part)) wrong(`${file} does not export ${part}`);
      registered.add(`${file}#${part}`);
    }
  }

  // Follow each import through the entry files that re-export it.
  const users = new Map<string, Set<string>>();
  const published = new Set<string>();
  const define = (from: string, name: string, seen = new Set<string>()): string | null => {
    const target = modules.get(from);
    if (!target || seen.has(from)) return null;
    if (name === "default" && target.main) return `${from}#${target.main}`;
    if (target.components.has(name)) return `${from}#${name}`;
    const next = target.reexports.get(name);
    return next ? define(next.from, next.name, seen.add(from)) : null;
  };
  for (const mod of modules.values()) {
    if (mod.path.startsWith(DESIGN_SYSTEM)) continue;
    for (const { from, name } of mod.imports) {
      const key = define(from, name);
      if (key) users.set(key, (users.get(key) ?? new Set()).add(areaOf(mod.path)));
    }
    for (const { from, name } of mod.reexports.values()) {
      const key = define(from, name);
      if (key) published.add(key);
    }
  }
  for (const mod of modules.values()) {
    if (!mod.path.startsWith(COMPONENTS)) continue;
    for (const [name, line] of mod.components) {
      const key = `${mod.path}#${name}`;
      if (registered.has(key) || name in NOT_SHOWN) continue;
      const outside = [...(users.get(key) ?? [])].filter((area) => area !== areaOf(mod.path));
      const shared = SYSTEM_FOLDERS.has(folderOf(mod.path)) ? outside.length > 0 || published.has(key) : outside.length > 1;
      if (shared) findings.push({ rule: "unregistered", file: mod.path, line, sample: `${name}, used in ${outside.join(", ") || "the kit's entry file"}` });
    }
  }
}

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
/** They hold or name marks. They count where no mark of the same drawing does. */
const HOLDERS = new Set(["g", "use", "text"]);
const GEOMETRY = new Set(["d", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "points", "transform", "strokeDasharray", "strokeDashoffset"]);
const EXTENT = /^(?:width|height|left|right|top|bottom|inlineSize|blockSize|insetInlineStart|insetInlineEnd|flexBasis|flexGrow|--[\w-]+)$/;
const LENGTH_OF_A_BAR = /^(?:width|height|inlineSize|blockSize|flexBasis|flexGrow|flex)$/;
/** Drawings that carry no data, with the reason. */
export const NOT_CHARTS: Readonly<Record<string, string>> = {
  "src/components/BrandMark.tsx": "The mark in the header.",
  "src/components/almanac/ThumbIndex.tsx": "The page itself, with a tick where each part starts.",
};

/** Whether an expression holds anything known only at runtime. */
function isComputed(node: ts.Node): boolean {
  let computed = false;
  const visit = (inner: ts.Node): void => {
    // Two written-out shapes and a switch between them are still an icon.
    if (ts.isConditionalExpression(inner)) return [inner.whenTrue, inner.whenFalse].forEach(visit);
    if (ts.isIdentifier(inner) || ts.isCallExpression(inner)) computed = true;
    if (!computed) ts.forEachChild(inner, visit);
  };
  visit(node);
  return computed;
}

const percent = (text: string) => /^\s*%/.test(text);

/** Whether a value is a share of something, worked out at runtime: `${n}%`, `n + "%"`, or a helper that returns one. */
function isComputedShare(expression: ts.Expression, locals: LocalNames): boolean {
  return locals
    .resolve(expression)
    .flatMap((node) => (isFunctionNode(node) ? returnedExpressions(node) : [node]))
    .some(
      (node) =>
        (ts.isTemplateExpression(node) && node.templateSpans.some((span) => percent(span.literal.text))) ||
        (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken && ts.isStringLiteralLike(node.right) && percent(node.right.text)),
    );
}

/** `value * 2`: an amount turned into a length. */
function isScaled(expression: ts.Expression, locals: LocalNames): boolean {
  return locals.resolve(expression).some((node) => ts.isBinaryExpression(node) && [ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken].includes(node.operatorToken.kind) && isComputed(node));
}

function checkCharts(mod: Module, findings: SystemFinding[]): void {
  if (mod.path.startsWith(KIT) || mod.path in NOT_CHARTS) return;
  const { source } = mod;
  const locals = new LocalNames(source);
  const report = (node: ts.Node, sample: string) =>
    findings.push({ rule: "chart-outside-kit", file: mod.path, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, sample: sample.replace(/\s+/g, " ").slice(0, 100) });
  const drawings = new Set<ts.Node>();
  const holders: ts.Node[] = [];
  const drawingOf = (node: ts.Node): ts.Node => (!node.parent || (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "svg") ? node : drawingOf(node.parent));
  const visit = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      // motion.path is a path.
      const tag = node.tagName.getText(source).replace(/^(?:motion|m)\./, "");
      if (tag === "canvas") report(node, "<canvas>");
      if (SHAPES.has(tag) || HOLDERS.has(tag)) {
        // An icon is written out; a mark is placed by its data.
        const placed = node.attributes.properties.some(
          (entry) =>
            // {...mark} can place it as well as x={mark.x}.
            ts.isJsxSpreadAttribute(entry) ||
            (GEOMETRY.has(entry.name.getText(source)) &&
              entry.initializer !== undefined &&
              ts.isJsxExpression(entry.initializer) &&
              entry.initializer.expression !== undefined &&
              isComputed(entry.initializer.expression)),
        );
        if (placed && SHAPES.has(tag)) {
          report(node, node.getText(source));
          drawings.add(drawingOf(node));
        } else if (placed) holders.push(node);
      }
    }
    // A bar drawn with a box: width: `${share}%`, height: value * 2, or flexGrow: value.
    // One style object draws one mark, however many of its lengths come from the data.
    if (ts.isObjectLiteralExpression(node)) {
      const bar = node.properties.find((property) => {
        if (!ts.isPropertyAssignment(property)) return false;
        const name = property.name.getText(source).replace(/^["'\[]+|["'\]]+$/g, "");
        const value = property.initializer;
        return (EXTENT.test(name) && isComputedShare(value, locals)) || (LENGTH_OF_A_BAR.test(name) && isScaled(value, locals)) || (/^flex(?:Grow)?$/.test(name) && isComputed(value));
      });
      if (bar) report(bar, bar.getText(source));
    }
    // A bar stretched from its data, or a pie.
    if ((ts.isTemplateExpression(node) && /scale[XY]?\($/.test(node.head.text)) || (ts.isTemplateLiteralToken(node) && /conic-gradient\(/.test(node.text)) || (ts.isStringLiteral(node) && /conic-gradient\(/.test(node.text))) {
      report(node, node.getText(source));
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && /^(?:d3(?:-|$)|recharts|@visx\/|chart\.js|victory|@nivo\/)/.test(node.moduleSpecifier.text)) {
      report(node, node.getText(source));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const node of holders) {
    const drawing = drawingOf(node);
    if (drawings.has(drawing)) continue;
    drawings.add(drawing);
    report(node, node.getText(source));
  }
}

function checkElements(mod: Module, findings: SystemFinding[], allowed: Set<string>): void {
  if (mod.path.startsWith(`${COMPONENTS}editorial/`)) return;
  const { source } = mod;
  const excused = new Map<string, number>();
  const visit = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const attribute = (name: string) => {
        const match = node.attributes.properties.find((entry) => ts.isJsxAttribute(entry) && entry.name.getText(source) === name);
        return match && ts.isJsxAttribute(match) ? (match.initializer?.getText(source) ?? "") : "";
      };
      const tag = node.tagName.getText(source);
      // No Button fits inside a drawing; checkCharts sends those to the kit.
      const isMark = SHAPES.has(tag) || HOLDERS.has(tag);
      /** Every value an attribute can take, also behind a condition. */
      const words = (name: string) => [...attribute(name).matchAll(/["'`]([\w-]+)["'`]/g)].map((match) => match[1]);
      const found = [tag, ...words("type").map((type) => `${tag} ${type}`), ...words("role").filter((role) => !isMark || role !== "button").map((role) => `role ${role}`)].filter((key) => Object.hasOwn(INSTEAD, key));
      if (attribute("popover") || node.attributes.properties.some((entry) => ts.isJsxAttribute(entry) && entry.name.getText(source) === "popover")) found.push("popover");
      // .icon-button is a shared class with an entry of its own.
      if (tag === "button" && !mod.path.startsWith(KIT) && !mod.path.startsWith(DESIGN_SYSTEM) && !/["'`\s]icon-button["'`\s]/.test(attribute("className"))) {
        findings.push({ rule: "plain-button", file: mod.path, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, sample: node.getText(source).replace(/\s+/g, " ").slice(0, 100) });
      }
      if (/["'`\s]btn["'`\s]/.test(attribute("className"))) found.push("btn");
      for (const element of new Set(found)) {
        const key = `${mod.path}: ${element}`;
        // One reason excuses one element, or as many as TIMES says.
        excused.set(key, (excused.get(key) ?? 0) + 1);
        if (key in HAND_MADE && (excused.get(key) ?? 0) <= (TIMES[key] ?? 1)) allowed.add(key);
        else findings.push({ rule: "hand-made", file: mod.path, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, sample: `${element}: use ${INSTEAD[element]}` });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/** The classes a selector styles, as opposed to the ones it only looks inside. */
function styledClasses(selector: string): string[] {
  const last = selector.replace(/:(?:not|has|where|is)\((?:[^()]|\([^()]*\))*\)/g, "").trim().split(/[\s>+~]+/).at(-1) ?? "";
  return [...last.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((match) => match[1]);
}

function checkStyles(files: readonly GateFile[], registered: ReadonlySet<string>, findings: SystemFinding[]): void {
  const blocks = new Map<string, { file: string; line: number; selector: string }[]>();
  for (const { path: file, text } of files) {
    const root = postcss.parse(text, { from: file });
    // A registered component names its own parts as it likes.
    const owns = OWNS_PRIMITIVES.some((pattern) => pattern.test(file)) || registered.has(path.posix.dirname(file));
    const seen = new Set<string>();
    root.walkRules((rule: Rule) => {
      if (rule.parent?.type === "atrule" && /keyframes$/.test((rule.parent as postcss.AtRule).name)) return;
      const line = rule.source?.start?.line ?? 0;
      if (!owns) {
        for (const name of rule.selectors.flatMap(styledClasses)) {
          const word = name.split(/[-_]+/).at(-1)!;
          if (seen.has(name) || !Object.hasOwn(PRIMITIVE_CLASS, word)) continue;
          seen.add(name);
          findings.push({ rule: "duplicate-class", file, line, sample: `.${name}: use ${PRIMITIVE_CLASS[word]}` });
        }
      }
      const declarations = rule.nodes.filter((node) => node.type === "decl").map((node) => `${node.prop}: ${node.value.replace(/\s+/g, " ")}`);
      if (declarations.length >= COPIED_FROM && rule.nodes.every((node) => node.type !== "rule")) {
        const key = declarations.sort().join("; ");
        blocks.set(key, [...(blocks.get(key) ?? []), { file, line, selector: rule.selector }]);
      }
    });
  }
  for (const copies of blocks.values()) {
    const [first, ...others] = copies;
    for (const copy of others) {
      if (copy.file === first.file) continue;
      findings.push({ rule: "copied-style", file: copy.file, line: copy.line, sample: `${copy.selector.replace(/\s+/g, " ")} repeats ${first.selector.replace(/\s+/g, " ")} in ${first.file}` });
    }
  }
}

/** Shorter blocks are often the same by chance. */
const COPIED_FROM = 5;

export interface SystemGateResult {
  findings: SystemFinding[];
  /** Entries of HAND_MADE that no longer excuse anything. */
  staleReasons: string[];
}

export function runSystemGate(files: readonly GateFile[]): SystemGateResult {
  const findings: SystemFinding[] = [];
  const known = new Set(files.map((file) => file.path));
  const modules = new Map(
    files.filter(({ path: file }) => /\.tsx?$/.test(file) && !TEST_FILE.test(file)).map((file) => [file.path, readModule(file, known)]),
  );
  checkRegistry(files, modules, findings);

  const allowed = new Set<string>();
  const owners = new Map<string, string>();
  for (const mod of modules.values()) {
    checkCharts(mod, findings);
    checkElements(mod, findings, allowed);
    if (!mod.path.startsWith(COMPONENTS)) continue;
    for (const [name, line] of mod.components) {
      const owner = owners.get(name);
      if (owner) findings.push({ rule: "duplicate-name", file: mod.path, line, sample: `${name} is also in ${owner}` });
      else owners.set(name, mod.path);
    }
  }
  const folders = new Set(readRegistry(files).map(({ file }) => path.posix.dirname(file)).filter((folder) => folder.startsWith(COMPONENTS)));
  checkStyles(files.filter(({ path: file }) => file.endsWith(".css")), folders, findings);
  return { findings, staleReasons: Object.keys(HAND_MADE).filter((key) => !allowed.has(key)) };
}
