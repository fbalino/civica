/**
 * The design-token gate: every colour, size, and duration in the interface
 * comes from `src/app/styles/tokens.css`.
 *
 * CSS is read with PostCSS and TSX with the TypeScript parser, so a rule sees
 * declarations and style props rather than text. Findings carry a rule id;
 * `scripts/validate-design-tokens.ts` compares counts per rule and file with a
 * baseline that can only go down.
 */
import postcss, { type Root } from "postcss";
import ts from "typescript";

import { PALETTE_PREFIX, readTokenModel, TOKEN_STYLESHEET, type TokenModel } from "./token-model";

/** Widths a media query may use, in px. Mirrored in DESIGN.md. */
export const BREAKPOINTS = [480, 640, 768, 960, 1200, 1280] as const;

export const RULES = {
  "undefined-token": "This var() points at a token nothing defines, so the declaration is dropped.",
  "unread-token": "Nothing reads this token. Delete it, or use it.",
  "palette-leak": "--palette-* is private to tokens.css. Read a role such as --color-text-primary.",
  "theme-gap": "This colour role has one value in both themes. Give it a dark value, or move it to the @theme-independent block and say why.",
  "color-space": "Mix colours `in oklab`. Other spaces shift the hue of a tint on ivory.",
  "raw-color": "Use a colour role: var(--color-*), var(--gov-*), var(--series-*).",
  "raw-font-family": "Use var(--font-heading), var(--font-body), or var(--font-code).",
  "raw-font-size": "Use var(--text-*).",
  "raw-font-weight": "Use var(--font-weight-*).",
  "raw-leading": "Use var(--leading-*).",
  "raw-tracking": "Use var(--tracking-*).",
  "raw-spacing": "Use var(--space-*) for padding, margin, and gap.",
  "raw-radius": "Use var(--radius-*).",
  "raw-motion": "Use var(--duration-*) and var(--ease-*).",
  "breakpoint": `Media queries use ${BREAKPOINTS.join(", ")}px, or the 1px complement.`,
  "inline-style": "Move fixed styling to a class. Keep style= for values computed at runtime.",
} as const;

export type RuleId = keyof typeof RULES;

export interface Finding {
  rule: RuleId;
  file: string;
  line: number;
  sample: string;
}

export interface GateFile {
  path: string;
  text: string;
}

/** Tokens kept although nothing reads them yet, with the reason. */
export const KEPT_TOKENS: Readonly<Record<string, string>> = {
  "--leading-loose": "top step of the owner-approved leading scale",
  "--ramp-indicator-1": "a sequential ramp is one unit; maps use the other steps",
  "--ramp-indicator-3": "a sequential ramp is one unit; maps use the other steps",
};

/** Places where listing a token is documentation, not use. */
const CATALOGUE_FILES = [/^src\/app\/design-system\/page\.tsx$/, /^src\/lib\/design\//];

/** Files whose raw colours are data for something CSS cannot reach. */
const RAW_COLOR_EXEMPT = [
  /^src\/app\/design-system\//, // the reference page shows literals on purpose
  /^src\/lib\/og/, // share images are baked outside the browser
];

const TEST_FILE = /\.(?:test|spec)\.tsx?$|\/__tests__\/|\/__fixtures__\//;

/* ── Declaration rules, shared by CSS and style props ───────────── */

const NAMED_COLORS = new Set(
  ("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen").split(" "),
);
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const COLOR_PROPERTY = /^(?:color|background(?:-color|-image)?|border(?:-\w+)*|outline(?:-color)?|fill|stroke|(?:box|text)-shadow|caret-color|accent-color|text-decoration(?:-color)?|column-rule(?:-color)?|stop-color|flood-color|scrollbar-color|--.+)$/;
const LENGTH = /-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|ch|ex|vw|vh|svh|dvh|vmin|vmax|pt|cm|mm|in)\b/gi;
const EASING = /\b(?:cubic-bezier|steps|linear)\(|(?<![\w-])(?:ease(?:-in)?(?:-out)?|linear)(?![\w-])/i;
const DURATION = /(?<![\w.-])(?:\d+\.?\d*|\.\d+)m?s\b/gi;

/** Removes var() names, url() bodies, and strings, keeping var() fallbacks. */
function literalPart(value: string): string {
  return value
    .replace(/url\([^)]*\)/gi, " ")
    .replace(/"[^"]*"|'[^']*'/g, " ")
    .replace(/var\(\s*--[\w-]+/g, "(");
}

const rawLengths = (value: string, allowed: RegExp) =>
  (literalPart(value).match(LENGTH) ?? []).filter((length) => !allowed.test(length));

function hasRawColor(property: string, value: string): boolean {
  const literal = literalPart(value);
  if (COLOR_LITERAL.test(literal)) return true;
  return (
    COLOR_PROPERTY.test(property) &&
    (literal.toLowerCase().match(/(?<![\w-])[a-z]+(?![\w-])/g) ?? []).some((word) => NAMED_COLORS.has(word))
  );
}

/** Rules one `property: value` pair breaks. `property` is in CSS spelling. */
export function checkDeclaration(property: string, value: string): RuleId[] {
  const broken: RuleId[] = [];
  const literal = literalPart(value).trim();
  const isKeyword = /^(?:inherit|initial|unset|revert|normal|auto|none|0)$/.test(literal);
  if (hasRawColor(property, value)) broken.push("raw-color");
  if (/color-mix\(\s*in\s+(?!oklab\b)/i.test(value)) broken.push("color-space");
  if (property === "font-family" && !isKeyword && /[a-z"']/i.test(value.replace(/var\([^)]*\)/g, ""))) {
    broken.push("raw-font-family");
  }
  if (property === "font-size" && !isKeyword) {
    if (rawLengths(value, /^(?:0\w*|1em)$/).length > 0 || /\d%|(?:small|medium|large)\b/.test(literal)) broken.push("raw-font-size");
  }
  if (property === "font" && !isKeyword) {
    if (rawLengths(value, /^$/).length > 0) broken.push("raw-font-size");
    if (/["']|serif|monospace|system-ui/.test(value)) broken.push("raw-font-family");
  }
  if (property === "font-weight" && /\b(?:\d{3}|bold|bolder|lighter)\b/.test(literal)) broken.push("raw-font-weight");
  if (property === "line-height" && !isKeyword && !/^1$/.test(literal) && /\d/.test(literal)) broken.push("raw-leading");
  if (property === "letter-spacing" && !isKeyword && rawLengths(value, /^0\w*$/).length > 0) broken.push("raw-tracking");
  if (/^(?:padding|margin)(?:-\w+)*$|^(?:row-|column-)?gap$/.test(property)) {
    if (rawLengths(value, /^-?(?:0\w*|1px)$/).length > 0) broken.push("raw-spacing");
  }
  if (/^border(?:-\w+)*-radius$/.test(property) && rawLengths(value, /^0\w*$/).length > 0) broken.push("raw-radius");
  if (/^(?:transition|animation)(?:-duration|-delay|-timing-function)?$/.test(property) && !isKeyword) {
    const durations = (literal.match(DURATION) ?? []).filter((time) => !/^0(?:\.0+)?m?s$/.test(time));
    if (durations.length > 0 || EASING.test(literal)) broken.push("raw-motion");
  }
  return broken;
}

/* ── CSS ────────────────────────────────────────────────────────── */

function checkMedia(params: string): boolean {
  const allowed = (width: number, slack: number) =>
    (BREAKPOINTS as readonly number[]).some((step) => width === step || width === step + slack);
  const within = [...params.matchAll(/\b(min|max)-width\s*:\s*([\d.]+)(px|em|rem)?/g)].every(
    ([, side, width, unit]) => (unit ?? "px") === "px" && allowed(Number(width), side === "max" ? -1 : 1),
  );
  const ranges = [...params.matchAll(/width\s*[<>]=?\s*([\d.]+)(px|em|rem)|([\d.]+)(px|em|rem)\s*[<>]=?\s*width/g)].every(
    (match) => (match[2] ?? match[4]) === "px" && allowed(Number(match[1] ?? match[3]), 0),
  );
  return within && ranges;
}

const varNames = (value: string) => [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);

interface Names {
  /** Custom property names with where each was first seen. */
  defined: Map<string, { file: string; line: number }>;
  used: Map<string, { file: string; line: number }[]>;
  mentioned: Set<string>;
}

function noteUse(names: Names, name: string, file: string, line: number): void {
  const uses = names.used.get(name) ?? [];
  uses.push({ file, line });
  names.used.set(name, uses);
}

function checkStylesheet(file: string, root: Root, names: Names, findings: Finding[]): void {
  const isTokenFile = file === TOKEN_STYLESHEET;
  root.walkAtRules("media", (rule) => {
    if (!checkMedia(rule.params)) {
      findings.push({ rule: "breakpoint", file, line: rule.source?.start?.line ?? 0, sample: `@media ${rule.params}` });
    }
  });
  root.walkDecls((declaration) => {
    const { prop, value } = declaration;
    const line = declaration.source?.start?.line ?? 0;
    const parent = declaration.parent;
    // Font-face descriptors describe the font files themselves.
    if (parent?.type === "atrule" && (parent as postcss.AtRule).name === "font-face") return;
    if (prop.startsWith("--") && !names.defined.has(prop)) names.defined.set(prop, { file, line });
    for (const name of varNames(value)) {
      noteUse(names, name, file, line);
      if (name.startsWith(PALETTE_PREFIX) && !isTokenFile) {
        findings.push({ rule: "palette-leak", file, line, sample: `${prop}: ${value}` });
      }
    }
    for (const rule of checkDeclaration(prop, value)) {
      // The palette is where raw colours live.
      if (rule === "raw-color" && isTokenFile && prop.startsWith(PALETTE_PREFIX)) continue;
      findings.push({ rule, file, line, sample: `${prop}: ${value.replace(/\s+/g, " ")}` });
    }
  });
}

/* ── TSX ────────────────────────────────────────────────────────── */

const UNITLESS = new Set(["font-weight", "line-height", "opacity", "z-index", "flex", "flex-grow", "flex-shrink", "order", "zoom", "scale"]);
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const SVG_COLOR_ATTRIBUTES = new Set(["fill", "stroke", "color", "stopColor", "floodColor"]);

/** The literal a style prop holds, or null when it is computed at runtime. */
function staticValue(node: ts.Expression): string | number | null {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) {
    return -Number(node.operand.text);
  }
  if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) return staticValue(node.expression);
  return null;
}

/** The key of `name: v`, `"--name": v`, or `["--name" as string]: v`. */
function propertyName(property: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isPropertyAssignment(property)) return null;
  if (ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)) return property.name.text;
  const key = ts.isComputedPropertyName(property.name) ? staticValue(property.name.expression) : null;
  return typeof key === "string" ? key : null;
}

function checkSource(file: string, text: string, names: Names, findings: Finding[]): void {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const isCatalogue = CATALOGUE_FILES.some((pattern) => pattern.test(file));
  const colorExempt = RAW_COLOR_EXEMPT.some((pattern) => pattern.test(file));
  const report = (rule: RuleId, node: ts.Node, sample: string) => {
    if (rule === "raw-color" && colorExempt) return;
    findings.push({ rule, file, line: lineOf(node), sample: sample.replace(/\s+/g, " ").slice(0, 120) });
  };

  const checkStyleObject = (object: ts.ObjectLiteralExpression): boolean => {
    let hasStatic = false;
    for (const property of object.properties) {
      const name = propertyName(property);
      if (!name || name.startsWith("--") || !ts.isPropertyAssignment(property)) continue;
      const literals = ts.isConditionalExpression(property.initializer)
        ? [property.initializer.whenTrue, property.initializer.whenFalse]
        : [property.initializer];
      for (const literal of literals) {
        const value = staticValue(literal);
        if (value === null) continue;
        if (literal === property.initializer) hasStatic = true;
        const css = kebab(name);
        const written = typeof value === "number" && value !== 0 && !UNITLESS.has(css) ? `${value}px` : String(value);
        for (const rule of checkDeclaration(css, written)) {
          // Raw colours are reported once, by the string scan below.
          if (rule === "raw-color" && COLOR_LITERAL.test(written)) continue;
          report(rule, property, `${name}: ${written}`);
        }
      }
    }
    return hasStatic;
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
      const expression = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
      if (node.name.text === "style" && expression && ts.isObjectLiteralExpression(expression)) {
        if (checkStyleObject(expression)) report("inline-style", node, node.getText(source));
      }
      if (SVG_COLOR_ATTRIBUTES.has(node.name.text) && node.initializer && ts.isStringLiteral(node.initializer)) {
        if (NAMED_COLORS.has(node.initializer.text.toLowerCase())) report("raw-color", node, node.getText(source));
      }
    }
    if (ts.isVariableDeclaration(node) && node.initializer && /CSSProperties/.test(node.type?.getText(source) ?? "")) {
      const walkObjects = (inner: ts.Node): void => {
        if (ts.isObjectLiteralExpression(inner)) checkStyleObject(inner);
        ts.forEachChild(inner, walkObjects);
      };
      walkObjects(node.initializer);
    }
    if (ts.isPropertyAssignment(node) && propertyName(node)?.startsWith("--")) {
      const name = propertyName(node)!;
      if (!names.defined.has(name)) names.defined.set(name, { file, line: lineOf(node) });
    }
    const literal = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) ? node.text : null;
    if (literal !== null) {
      if (
        ts.isCallExpression(node.parent) &&
        node.parent.expression.getText(source).endsWith("setProperty") &&
        literal.startsWith("--") &&
        !names.defined.has(literal)
      ) {
        names.defined.set(literal, { file, line: lineOf(node) });
      }
      for (const name of varNames(literal)) {
        if (name.startsWith(PALETTE_PREFIX)) report("palette-leak", node, literal);
        // `var(--gov-${key})` names a family; only whole names can be checked.
        const whole = ts.isStringLiteralLike(node) || ts.isTemplateTail(node) || !literal.endsWith(name);
        if (whole && !isCatalogue) noteUse(names, name, file, lineOf(node));
      }
      // Read by name, as in getPropertyValue("--x"). Command-line flags look
      // the same, so a bare name proves use but never an undefined token.
      if (/^--[\w-]+$/.test(literal) && !isCatalogue && !ts.isPropertyAssignment(node.parent)) {
        names.mentioned.add(literal);
      }
      if (COLOR_LITERAL.test(literal) && !/^#[\w-]*$/.test(literal.replace(/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i, "hex"))) {
        report("raw-color", node, literal);
      }
      if (/color-mix\(\s*in\s+(?!oklab\b)/i.test(literal)) {
        if (!findings.some((finding) => finding.rule === "color-space" && finding.file === file && finding.line === lineOf(node))) {
          report("color-space", node, literal);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

/* ── Whole-system rules ─────────────────────────────────────────── */

function checkTokens(model: TokenModel, names: Names, findings: Finding[]): void {
  for (const [name, uses] of names.used) {
    if (names.defined.has(name)) continue;
    for (const { file, line } of uses) findings.push({ rule: "undefined-token", file, line, sample: `var(${name})` });
  }
  for (const [name, { file, line }] of names.defined) {
    if (!file.endsWith(".css") || names.used.has(name) || names.mentioned.has(name) || name in KEPT_TOKENS) continue;
    findings.push({ rule: "unread-token", file, line, sample: name });
  }
  for (const name of model.light.keys()) {
    if (name.startsWith(PALETTE_PREFIX) || model.themeIndependent.has(name)) continue;
    const value = model.resolve(name, "light");
    if (COLOR_LITERAL.test(value) && value === model.resolve(name, "dark")) {
      findings.push({ rule: "theme-gap", file: TOKEN_STYLESHEET, line: model.lines.get(name) ?? 0, sample: `${name}: ${value}` });
    }
  }
}

export function runTokenGate(files: readonly GateFile[]): Finding[] {
  const findings: Finding[] = [];
  const names: Names = { defined: new Map(), used: new Map(), mentioned: new Set() };
  let model: TokenModel | null = null;
  for (const { path, text } of files) {
    if (TEST_FILE.test(path)) continue;
    if (path.endsWith(".css")) {
      const root = postcss.parse(text, { from: path });
      if (path === TOKEN_STYLESHEET) model = readTokenModel(root);
      checkStylesheet(path, root, names, findings);
    } else if (/\.tsx?$/.test(path)) {
      checkSource(path, text, names, findings);
    }
  }
  if (!model) throw new Error(`${TOKEN_STYLESHEET} is missing from the gate's input`);
  checkTokens(model, names, findings);
  return findings;
}

/* ── Baseline ───────────────────────────────────────────────────── */

/**
 * Findings allowed per rule and file. A file that is not listed allows none.
 * A rule that is not listed is new: --update-baseline records it once.
 */
export type Baseline = Partial<Record<RuleId, Record<string, number>>>;

export function countFindings(findings: readonly Finding[]): Baseline {
  const counts: Baseline = {};
  for (const { rule, file } of findings) {
    const files = (counts[rule] ??= {});
    files[file] = (files[file] ?? 0) + 1;
  }
  return counts;
}

export interface BaselineComparison {
  /** New findings: a count above the baseline for that rule and file. */
  regressions: { rule: RuleId; file: string; count: number; allowed: number }[];
  /** How many findings the baseline still allows that no longer exist. */
  improvements: number;
  /** The baseline to write: known rules lowered, new rules recorded. */
  lowered: Baseline;
}

/** Once a rule is listed its counts only go down, and `{}` stays at zero. */
export function compareWithBaseline(current: Baseline, baseline: Baseline): BaselineComparison {
  const regressions: BaselineComparison["regressions"] = [];
  const lowered: Baseline = {};
  let improvements = 0;
  for (const rule of Object.keys(RULES) as RuleId[]) {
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
