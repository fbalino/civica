/**
 * The design-token gate: every color, size, and duration in the interface
 * comes from `src/app/styles/tokens.css`.
 *
 * CSS is read with PostCSS and TSX with the TypeScript parser, so a rule sees
 * declarations and style props rather than text. Findings carry a rule id;
 * `scripts/validate-design-tokens.ts` compares counts per rule and file with a
 * baseline that can only go down.
 */
import postcss, { type Root } from "postcss";
import ts from "typescript";

import type { Finding, GateFile } from "./ratchet";
import { isTokenBlock, readTokenModel, TOKEN_STYLESHEET, type TokenModel } from "./token-model";

/** Widths a media query may use, in px. Mirrored in DESIGN.md. */
export const BREAKPOINTS = [480, 640, 768, 960, 1200, 1280] as const;

export const RULES = {
  "undefined-token": "This var() points at a token nothing defines, so the declaration is dropped.",
  "unread-token": "Nothing reads this token. Delete it, or use it.",
  "theme-gap": "This color has a value in one theme only, or the same in both. Give it both, or move it to the @theme-independent block and say why.",
  "color-space": "Mix colors `in oklab`. Other spaces shift the hue of a tint.",
  "raw-color": "Use a color from tokens.css: var(--ink-*), var(--surface-*), var(--series-*). Raw colors live only in its token blocks.",
  "raw-font-family": "There is one family, inherited from body. Use var(--font-code) for code.",
  "raw-font-size": "Use var(--text-*).",
  "raw-font-weight": "Use var(--weight-*).",
  "raw-leading": "Use var(--lead-*).",
  "raw-tracking": "Use var(--track-*).",
  "raw-spacing": "Use var(--s-*) for padding, margin, and gap.",
  "raw-line": "Lines are var(--hair) or var(--stroke) wide.",
  "raw-layer": "Use var(--z-*).",
  "page-size": "A page sets no size of its own. Use the grid (--page, --margin, --width-text, --rail, --rail-compact, --context, --plate), or give the component the size.",
  "raw-radius": "Corners are square. Only a mark that stands for a point is round: var(--radius-mark).",
  "shadow": "Nothing casts a shadow. Use a line, var(--hair) solid var(--rule-hair), or an inset ring.",
  "uppercase": "Write the label in sentence case.",
  "keyframes": "Animations use the shared keyframes in src/app/styles/motion.css.",
  "undefined-keyframes": "Nothing defines these keyframes, so nothing moves.",
  "unread-keyframes": "No animation uses these keyframes. Delete them, or use them.",
  "raw-motion": "Use var(--duration-*) and var(--ease-*).",
  "breakpoint": `Media queries use ${BREAKPOINTS.join(", ")}px, or the 1px complement.`,
  "inline-style": "Move fixed styling to a class. Keep style= for values computed at runtime.",
} as const;

export type RuleId = keyof typeof RULES;

export type TokenFinding = Finding<RuleId>;

/** Tokens kept although nothing reads them yet, with the reason. */
export const KEPT_TOKENS: Readonly<Record<string, string>> = {};

/** The one stylesheet that defines keyframes. */
const KEYFRAMES_STYLESHEET = "src/app/styles/motion.css";

/** The gates themselves, whose rules spell out token names. */
const CATALOGUE_FILES = [/^src\/lib\/design\//];
/** Showing a token here is documentation: it must exist, but this does not keep it alive. */
const REFERENCE = /^src\/app\/(?:design-system\/|styles\/routes\/design-system\.css$)/;

/** Files whose raw colors are data for something CSS cannot reach. */
const RAW_COLOR_EXEMPT = [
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
    // A relative color computes from a token; it names none of its own.
    .replace(/\bokl(?:ab|ch)\(\s*from\s+var\(/gi, "(var(")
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

/** Rings and inset lines are lines. An offset outside or a blur is a shadow. */
function castsShadow(value: string): boolean {
  return value.split(/,(?![^(]*\))/).some((layer) => {
    const [x, y, blur] = (layer.replace(/\([^)]*\)/g, " ").match(/-?[\d.]+(?:px|r?em)?(?![\w%])/g) ?? []).map(parseFloat);
    return (blur ?? 0) !== 0 || (!/\binset\b/.test(layer) && ((x ?? 0) !== 0 || (y ?? 0) !== 0));
  });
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
  // A size kept between two tokens may be worked out from its container.
  if (property === "font-size" && !isKeyword && !/^clamp\(\s*var\(--text-\d+\)\s*,\s*calc\([^,]*var\(.*,\s*var\(--text-\d+\)\s*\)$/.test(value.trim())) {
    // calc(var(--text-14) * 1.13) is a size of its own as much as 15.8px is.
    if (rawLengths(value, /^(?:0\w*|1em)$/).length > 0 || /\d%|(?:small|medium|large)\b|[*/]\s*[\d.]|[\d.]\s*\*/.test(literal)) broken.push("raw-font-size");
  }
  if (property === "font" && !isKeyword) {
    if (rawLengths(value, /^$/).length > 0) broken.push("raw-font-size");
    if (/["']|serif|monospace|system-ui/.test(value)) broken.push("raw-font-family");
  }
  if (property === "font-weight" && /\b(?:\d{3}|bold|bolder|lighter)\b/.test(literal)) broken.push("raw-font-weight");
  if (property === "line-height" && !isKeyword && !/^1$/.test(literal) && /\d/.test(literal)) broken.push("raw-leading");
  if (property === "letter-spacing" && !isKeyword && rawLengths(value, /^0\w*$/).length > 0) broken.push("raw-tracking");
  if (/^(?:padding|margin)(?:-\w+)*$|^(?:row-|column-)?gap$/.test(property)) {
    // Twice a step is still the scale; 3.37 times one is not.
    if (rawLengths(value, /^-?(?:0\w*|1px)$/).length > 0 || /\)\s*[*/]\s*-?\d*\.\d|\d*\.\d+\s*\*\s*\(/.test(literal)) broken.push("raw-spacing");
  }
  if (/^(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|outline|column-rule)(?:-width)?$/.test(property) && !isKeyword) {
    if (rawLengths(value, /^0\w*$/).length > 0) broken.push("raw-line");
  }
  // 0 and -1 say "in the page" and "behind it"; anything above has a name.
  if (property === "z-index" && /^[1-9]\d*$/.test(literal)) broken.push("raw-layer");
  if (/^border(?:-\w+)*-radius$/.test(property) && !isKeyword && /[\d.]+(?:px|r?em|%)/.test(literal)) broken.push("raw-radius");
  if ((property === "box-shadow" && castsShadow(literal)) || (/^(?:backdrop-)?filter$/.test(property) && /drop-shadow\(/.test(literal))) broken.push("shadow");
  if ((property === "text-transform" && /\buppercase\b/.test(literal)) || (/^font-variant(?:-caps)?$/.test(property) && /-caps\b|\bunicase\b/.test(literal))) broken.push("uppercase");
  if (/^(?:transition|animation)(?:-duration|-delay|-timing-function)?$/.test(property) && !isKeyword) {
    const durations = (literal.match(DURATION) ?? []).filter((time) => !/^0(?:\.0+)?m?s$/.test(time));
    if (durations.length > 0 || EASING.test(literal)) broken.push("raw-motion");
  }
  return broken;
}

const SIZE_PROPERTY = /^(?:(?:min|max)-)?(?:width|height|inline-size|block-size)$|^grid(?:-(?:auto|template))?-(?:columns|rows)$|^(?:top|right|bottom|left|inset(?:-\w+)*)$|^flex(?:-basis)?$/;
/** The stylesheet of a page, as opposed to a shared one or a component's. */
const PAGE_STYLESHEET = /^src\/app\/(?!styles\/[^/]+\.css$)/;

/** A size written out in the stylesheet of a page. */
function hasPageSize(property: string, value: string): boolean {
  return SIZE_PROPERTY.test(property) && rawLengths(value, /^-?(?:0\w*|1px)$/).length > 0;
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

/** Stands in for `${…}` when CSS inside a template literal is parsed. */
const COMPUTED = "/**/";
const varNames = (value: string) => [...value.matchAll(/var\(\s*(--[\w-]+)(?![\w-]|\/\*)/g)].map((match) => match[1]);

interface Names {
  /** Custom property names with where each was first seen. */
  defined: Map<string, { file: string; line: number }>;
  used: Map<string, { file: string; line: number }[]>;
  mentioned: Set<string>;
  keyframes: { defined: Map<string, { file: string; line: number }>; used: { name: string; file: string; line: number }[]; passed: Set<string> };
}

/** The keyframes an `animation` or `animation-name` value asks for. */
function animationNames(property: string, value: string): string[] {
  if (!/^animation(?:-name)?$/.test(property)) return [];
  return value
    .split(/,(?![^(]*\))/)
    .map((layer) =>
      literalPart(layer)
        .replace(/\([^)]*\)/g, " ")
        .split(/\s+/)
        .find((word) => /^[a-z][\w-]*$/i.test(word) && !ANIMATION_KEYWORD.test(word)),
    )
    .filter((name): name is string => name !== undefined);
}
const ANIMATION_KEYWORD =
  /^(?:none|inherit|initial|unset|revert|infinite|normal|reverse|alternate|alternate-reverse|forwards|backwards|both|running|paused|auto|linear|ease|ease-in|ease-out|ease-in-out|steps|cubic-bezier|calc|min|max)$/;

function noteUse(names: Names, name: string, file: string, line: number): void {
  const uses = names.used.get(name) ?? [];
  uses.push({ file, line });
  names.used.set(name, uses);
}

/** `firstLine` is where the CSS starts in its file. */
function checkStylesheet(file: string, root: Root, names: Names, findings: TokenFinding[], firstLine = 1): void {
  const isTokenFile = file === TOKEN_STYLESHEET;
  const lineOf = (node: postcss.Node) => (node.source?.start?.line ?? 1) + firstLine - 1;
  root.walkAtRules("media", (rule) => {
    if (!checkMedia(rule.params)) {
      findings.push({ rule: "breakpoint", file, line: lineOf(rule), sample: `@media ${rule.params}` });
    }
  });
  root.walkAtRules("keyframes", (rule) => {
    names.keyframes.defined.set(rule.params, { file, line: lineOf(rule) });
    if (file !== KEYFRAMES_STYLESHEET) findings.push({ rule: "keyframes", file, line: lineOf(rule), sample: `@keyframes ${rule.params}` });
  });
  root.walkDecls((declaration) => {
    const { prop, value } = declaration;
    const line = lineOf(declaration);
    const parent = declaration.parent;
    // Font-face descriptors describe the font files themselves.
    if (parent?.type === "atrule" && (parent as postcss.AtRule).name === "font-face") return;
    if (prop.startsWith("--") && !names.defined.has(prop)) names.defined.set(prop, { file, line });
    for (const name of varNames(value)) {
      noteUse(names, name, file, line);
    }
    // `--enter: enter-grow` hands a name on to an animation elsewhere.
    if (prop.startsWith("--")) names.keyframes.passed.add(value.trim());
    for (const name of animationNames(prop, value)) names.keyframes.used.push({ name, file, line });
    if (PAGE_STYLESHEET.test(file) && hasPageSize(prop, value)) {
      findings.push({ rule: "page-size", file, line, sample: `${prop}: ${value.replace(/\s+/g, " ")}` });
    }
    for (const rule of checkDeclaration(prop, value)) {
      if (rule === "raw-color" && isTokenFile && prop.startsWith("--") && isTokenBlock(parent)) continue;
      findings.push({ rule, file, line, sample: `${prop}: ${value.replace(/\s+/g, " ")}` });
    }
  });
}

/* ── TSX ────────────────────────────────────────────────────────── */

const UNITLESS = new Set(["font-weight", "line-height", "opacity", "z-index", "flex", "flex-grow", "flex-shrink", "order", "zoom", "scale"]);
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const SVG_COLOR_ATTRIBUTES = new Set(["fill", "stroke", "color", "stopColor", "floodColor"]);

/** Font keys mean type wherever they appear, so any object holding one is checked. */
const SVG_TYPE_ATTRIBUTES = new Set(["fontSize", "fontFamily", "fontWeight", "letterSpacing"]);
const FONT_KEY = /^(?:font(?:Size|Family|Weight)?|lineHeight|letterSpacing)$/;

/** The expression inside parentheses, `as`, `satisfies`, and `!`. */
function unwrap(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)
    ? unwrap(node.expression)
    : node;
}

/** Every expression `node` can evaluate to: both sides of `?:`, `&&`, `||`, and `??`. */
function branches(node: ts.Expression): ts.Expression[] {
  const inner = unwrap(node);
  if (ts.isConditionalExpression(inner)) return [...branches(inner.whenTrue), ...branches(inner.whenFalse)];
  if (
    ts.isBinaryExpression(inner) &&
    [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(inner.operatorToken.kind)
  ) {
    return [...branches(inner.left), ...branches(inner.right)];
  }
  return [inner];
}

/** The literal a style prop holds, or null when it is computed at runtime. */
function staticValue(expression: ts.Expression): string | number | null {
  const node = unwrap(expression);
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) {
    return -Number(node.operand.text);
  }
  return null;
}

/** The key of `name: v`, `"--name": v`, or `["--name" as string]: v`. */
function propertyName(property: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isPropertyAssignment(property)) return null;
  if (ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)) return property.name.text;
  const key = ts.isComputedPropertyName(property.name) ? staticValue(property.name.expression) : null;
  return typeof key === "string" ? key : null;
}

type FunctionNode = ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration | ts.MethodDeclaration;
export const isFunctionNode = (node: ts.Node): node is FunctionNode =>
  ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node);

export function returnedExpressions(node: FunctionNode): ts.Expression[] {
  if (!node.body) return [];
  if (!ts.isBlock(node.body)) return [node.body];
  const found: ts.Expression[] = [];
  const walk = (inner: ts.Node): void => {
    if (isFunctionNode(inner)) return;
    if (ts.isReturnStatement(inner) && inner.expression) found.push(inner.expression);
    ts.forEachChild(inner, walk);
  };
  walk(node.body);
  return found;
}

/**
 * Follows names to their declarations in the same file, so a style object is
 * found however it reaches `style=`. Scopes are ignored: every declaration
 * with the name counts.
 */
export class LocalNames {
  private readonly values = new Map<string, (ts.Expression | FunctionNode)[]>();

  constructor(source: ts.SourceFile) {
    const collect = (node: ts.Node): void => {
      const value = ts.isVariableDeclaration(node) ? node.initializer : ts.isFunctionDeclaration(node) ? node : undefined;
      const name = ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node) ? node.name : undefined;
      if (value && name && ts.isIdentifier(name)) this.values.set(name.text, [...(this.values.get(name.text) ?? []), value]);
      ts.forEachChild(node, collect);
    };
    collect(source);
  }

  /** What `start` can evaluate to, with names, calls, and members followed. */
  resolve(start: ts.Expression | FunctionNode): ts.Node[] {
    const seen = new Set<ts.Node>();
    const follow = (node: ts.Expression | FunctionNode): ts.Node[] => {
      if (seen.has(node)) return [];
      seen.add(node);
      if (isFunctionNode(node)) return [node];
      return branches(node).flatMap((value): ts.Node[] => {
        if (ts.isIdentifier(value)) return (this.values.get(value.text) ?? []).flatMap(follow);
        if (ts.isCallExpression(value)) {
          // A local helper, or a callback as in useMemo(() => ({ … })).
          return [value.expression, ...value.arguments.filter((argument) => isFunctionNode(argument))]
            .flatMap(follow)
            .filter(isFunctionNode)
            .flatMap(returnedExpressions)
            .flatMap(follow);
        }
        if (ts.isPropertyAccessExpression(value) || ts.isElementAccessExpression(value)) {
          const key = ts.isPropertyAccessExpression(value) ? value.name.text : staticValue(value.argumentExpression);
          return follow(value.expression)
            .filter(ts.isObjectLiteralExpression)
            .flatMap((object) => object.properties)
            .filter(ts.isPropertyAssignment)
            // A computed key can pick any member.
            .filter((property) => key === null || propertyName(property) === String(key))
            .flatMap((property) => follow(property.initializer));
        }
        return [value];
      });
    };
    return follow(start);
  }
}

/** CSS text held by a string or template, with each `${…}` left as a comment. */
function cssText(node: ts.Node): string | null {
  if (ts.isStringLiteralLike(node) || ts.isJsxText(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => COMPUTED + span.literal.text).join("");
  }
  return null;
}

/** The strings a `<style>` element renders. Raw-HTML sinks need a reviewed entry elsewhere, so only children count. */
function styleElementText(node: ts.JsxElement, locals: LocalNames): ts.Node[] {
  return node.children
    .flatMap((child) => (ts.isJsxExpression(child) ? (child.expression ? locals.resolve(child.expression) : []) : [child]))
    .filter((candidate) => cssText(candidate) !== null);
}

function checkSource(file: string, text: string, names: Names, findings: TokenFinding[]): void {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const isCatalogue = CATALOGUE_FILES.some((pattern) => pattern.test(file));
  const colorExempt = RAW_COLOR_EXEMPT.some((pattern) => pattern.test(file));
  // Such a file passes bare names to getPropertyValue, often through a helper.
  const readsByName = /\.getPropertyValue\(/.test(text);
  const locals = new LocalNames(source);
  const report = (rule: RuleId, node: ts.Node, sample: string) => {
    if (rule === "raw-color" && colorExempt) return;
    findings.push({ rule, file, line: lineOf(node), sample: sample.replace(/\s+/g, " ").slice(0, 120) });
  };

  const checkProperty = (property: ts.PropertyAssignment | ts.JsxAttribute, name: string, held: ts.Expression): void => {
    for (const literal of branches(held)) {
      const value = staticValue(literal);
      if (value === null) continue;
      const css = kebab(name);
      const written = typeof value === "number" && value !== 0 && !UNITLESS.has(css) ? `${value}px` : String(value);
      for (const rule of checkDeclaration(css, written)) {
        // Raw colors are reported once, by the string scan below.
        if (rule === "raw-color" && COLOR_LITERAL.test(written)) continue;
        report(rule, property, `${name}: ${written}`);
      }
    }
  };

  /** Checked objects, and whether each holds a value fixed at build time. */
  const styleObjects = new Map<ts.ObjectLiteralExpression, boolean>();
  const checkStyleObject = (object: ts.ObjectLiteralExpression): boolean => {
    const known = styleObjects.get(object);
    if (known !== undefined) return known;
    let hasStatic = false;
    styleObjects.set(object, hasStatic);
    for (const property of object.properties) {
      if (ts.isSpreadAssignment(property)) {
        if (checkStyleExpression(property.expression)) hasStatic = true;
        continue;
      }
      const name = propertyName(property);
      if (!name || name.startsWith("--") || !ts.isPropertyAssignment(property)) continue;
      if (staticValue(property.initializer) !== null) hasStatic = true;
      checkProperty(property, name, property.initializer);
    }
    styleObjects.set(object, hasStatic);
    return hasStatic;
  };
  const checkStyleExpression = (expression: ts.Expression | FunctionNode): boolean =>
    locals
      .resolve(expression)
      .flatMap((node) => (isFunctionNode(node) ? returnedExpressions(node).flatMap((value) => locals.resolve(value)) : [node]))
      .filter(ts.isObjectLiteralExpression)
      .map(checkStyleObject)
      .includes(true);

  const isStyleType = (type: ts.TypeNode | undefined) => /CSSProperties/.test(type?.getText(source) ?? "");
  const checkNestedObjects = (node: ts.Node): void => {
    if (ts.isObjectLiteralExpression(node)) checkStyleObject(node);
    ts.forEachChild(node, checkNestedObjects);
  };

  const styleElementNodes = new Set<ts.Node>();
  const checkStyleElements = (node: ts.Node): void => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "style") {
      for (const textNode of styleElementText(node, locals)) {
        if (styleElementNodes.has(textNode)) continue;
        styleElementNodes.add(textNode);
        const firstLine = source.getLineAndCharacterOfPosition(textNode.getStart(source, false)).line + 1;
        checkStylesheet(file, postcss.parse(cssText(textNode)!, { from: file }), names, findings, firstLine);
      }
    }
    ts.forEachChild(node, checkStyleElements);
  };
  checkStyleElements(source);

  const fontObjects: ts.ObjectLiteralExpression[] = [];
  const visit = (node: ts.Node): void => {
    if (styleElementNodes.has(node)) return;
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
      const expression = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
      if (/^style$|Style$/.test(node.name.text) && expression) {
        if (checkStyleExpression(expression)) report("inline-style", node, node.getText(source));
      }
      if (SVG_TYPE_ATTRIBUTES.has(node.name.text) && (expression ?? node.initializer)) {
        const held = expression ?? node.initializer!;
        // A bare number in an SVG attribute is a length.
        if (ts.isStringLiteral(held) && /^[\d.]+$/.test(held.text) && node.name.text !== "fontWeight") {
          for (const rule of checkDeclaration(kebab(node.name.text), `${held.text}px`)) report(rule, node, node.getText(source));
        } else if (ts.isExpression(held)) checkProperty(node, node.name.text, held);
      }
      if (SVG_COLOR_ATTRIBUTES.has(node.name.text) && node.initializer && ts.isStringLiteral(node.initializer)) {
        if (NAMED_COLORS.has(node.initializer.text.toLowerCase())) report("raw-color", node, node.getText(source));
      }
    }
    if ((ts.isVariableDeclaration(node) || ts.isParameter(node)) && node.initializer && isStyleType(node.type)) {
      checkNestedObjects(node.initializer);
    }
    if ((ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) && isStyleType(node.type)) checkNestedObjects(node.expression);
    if (isFunctionNode(node) && isStyleType(node.type)) checkStyleExpression(node);
    if (ts.isObjectLiteralExpression(node)) fontObjects.push(node);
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
        // `var(--form-${key})` names a family; only whole names can be checked.
        const whole = ts.isStringLiteralLike(node) || ts.isTemplateTail(node) || !literal.endsWith(name);
        if (whole && !isCatalogue) noteUse(names, name, file, lineOf(node));
      }
      // Command-line flags look like token names. A bare name always proves
      // use, but only a file that reads properties by name can break one.
      if (/^--[\w-]+$/.test(literal) && !isCatalogue && !ts.isPropertyAssignment(node.parent)) {
        if (readsByName) noteUse(names, literal, file, lineOf(node));
        else if (!REFERENCE.test(file)) names.mentioned.add(literal);
      }
      if (COLOR_LITERAL.test(literal) && !/^#[\w-]*$/.test(literal.replace(/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i, "hex"))) {
        report("raw-color", node, literal);
      }
      if (/color-mix\(\s*in\s+(?!oklab\b)/i.test(literal)) {
        if (!findings.some((finding) => finding.rule === "color-space" && finding.file === file && finding.line === lineOf(node))) {
          report("color-space", node, literal);
        }
      }
      // CSS written into a string, as in cssText or an HTML fragment.
      for (const [sample, property, value] of literal.matchAll(/(?<![\w-])(font-size|font-family)\s*:\s*([^;}<]+)/g)) {
        for (const rule of checkDeclaration(property, value)) report(rule, node, sample);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  // Every style object is known by now; what is left is type set elsewhere.
  for (const object of fontObjects) {
    if (styleObjects.has(object)) continue;
    for (const property of object.properties) {
      const name = propertyName(property);
      if (name && FONT_KEY.test(name) && ts.isPropertyAssignment(property)) checkProperty(property, name, property.initializer);
    }
  }
}

/* ── Whole-system rules ─────────────────────────────────────────── */

function checkTokens(model: TokenModel, names: Names, findings: TokenFinding[]): void {
  for (const [name, uses] of names.used) {
    if (names.defined.has(name)) continue;
    for (const { file, line } of uses) findings.push({ rule: "undefined-token", file, line, sample: `var(${name})` });
  }
  for (const [name, { file, line }] of names.defined) {
    if (!file.endsWith(".css") || names.used.get(name)?.some((use) => !REFERENCE.test(use.file)) || names.mentioned.has(name) || name in KEPT_TOKENS) continue;
    findings.push({ rule: "unread-token", file, line, sample: name });
  }
  for (const { name, file, line } of names.keyframes.used) {
    if (!names.keyframes.defined.has(name)) findings.push({ rule: "undefined-keyframes", file, line, sample: `animation: ${name}` });
  }
  for (const [name, { file, line }] of names.keyframes.defined) {
    if (!names.keyframes.passed.has(name) && !names.keyframes.used.some((use) => use.name === name)) findings.push({ rule: "unread-keyframes", file, line, sample: `@keyframes ${name}` });
  }
  for (const name of model.dark.keys()) {
    if (!model.light.has(name)) findings.push({ rule: "theme-gap", file: TOKEN_STYLESHEET, line: 0, sample: `${name} is dark only` });
  }
  for (const name of model.light.keys()) {
    if (model.themeIndependent.has(name)) continue;
    const value = model.resolve(name, "light");
    if (COLOR_LITERAL.test(value) && value === model.resolve(name, "dark")) {
      findings.push({ rule: "theme-gap", file: TOKEN_STYLESHEET, line: model.lines.get(name) ?? 0, sample: `${name}: ${value}` });
    }
  }
}

export function runTokenGate(files: readonly GateFile[]): TokenFinding[] {
  const findings: TokenFinding[] = [];
  const names: Names = { defined: new Map(), used: new Map(), mentioned: new Set(), keyframes: { defined: new Map(), used: [], passed: new Set() } };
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
