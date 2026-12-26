import assert from "node:assert/strict";
import { test } from "node:test";

import { compareWithBaseline, countFindings, raisedSince } from "./ratchet";
import { checkDeclaration, RULES, runTokenGate, type RuleId, type TokenFinding } from "./token-gate";
import { readTokenModel, TOKEN_STYLESHEET } from "./token-model";

const TOKENS = `
:root { --text-12: 12px; --s-2: 8px; }
:root { --ink-1: oklch(0.19 0.008 260); }
[data-theme="dark"] { --ink-1: oklch(0.955 0.003 250); }
`;
const CLEAN = ".ok { color: var(--ink-1); font-size: var(--text-12); padding: var(--s-2); }";

function gate(files: Record<string, string>): TokenFinding[] {
  return runTokenGate(
    Object.entries({ [TOKEN_STYLESHEET]: TOKENS, "src/app/clean.css": CLEAN, ...files }).map(([path, text]) => ({ path, text })),
  );
}
const rulesFor = (files: Record<string, string>) => gate(files).map((finding) => finding.rule);

test("a stylesheet that only reads tokens passes", () => {
  assert.deepEqual(gate({}), []);
});

const BAD_CSS: [sample: string, rule: RuleId][] = [
  [".a { color: #fff; }", "raw-color"],
  [".a { color: white; }", "raw-color"],
  [".a { color: oklab(50% 0 0); }", "raw-color"],
  [".a { background: hsl(20 50% 50%); }", "raw-color"],
  [".a { border: 1px solid color(display-p3 1 0 0); }", "raw-color"],
  [".a { box-shadow: 0 1px 2px rgb(0 0 0 / 0.2); }", "raw-color"],
  // A themed component rule is not a token block.
  ['[data-theme="dark"] .a { color: #fff; }', "raw-color"],
  [".a { color: color-mix(in oklch, var(--ink-1) 10%, transparent); }", "color-space"],
  // A token block is the only home of a raw color, even for a custom property.
  [":root { --mine: #fff; } .a { color: var(--mine); }", "raw-color"],
  [".a { color: oklab(from #fff l a b); }", "raw-color"],
  [".a { color: var(--color-ink-navy); }", "undefined-token"],
  [".a { font-size: var(--text-11, 11px); }", "undefined-token"],
  [".a { font-size: 11px; }", "raw-font-size"],
  [".a { font-size: .7rem; }", "raw-font-size"],
  [".a { font-size: max(11px, 1em); }", "raw-font-size"],
  [".a { font: 600 14px var(--font-body); }", "raw-font-size"],
  [".a { font-size: calc(var(--text-12) * 1.13); }", "raw-font-size"],
  [".a { gap: calc(var(--s-2) * 3.37); }", "raw-spacing"],
  [".a { font-variant-caps: all-small-caps; }", "uppercase"],
  [".a { box-shadow: inset 0 9px 30px var(--ink-1); }", "shadow"],
  [".a { font-family: Georgia, serif; }", "raw-font-family"],
  [".a { font-weight: 600; }", "raw-font-weight"],
  [".a { line-height: 1.55; }", "raw-leading"],
  [".a { letter-spacing: 0.06em; }", "raw-tracking"],
  [".a { font-size: clamp(var(--text-12), calc(3vw + var(--s-2)), var(--text-12)); }", "raw-font-size"],
  [".a { padding: 13px; }", "raw-spacing"],
  [".a { margin: 0 0 14px; }", "raw-spacing"],
  [".a { gap: 0.5rem; }", "raw-spacing"],
  [".a { border-radius: 10px; }", "raw-radius"],
  [".a { border-radius: 50%; }", "raw-radius"],
  [".a { box-shadow: 0 1px 2px var(--ink-1); }", "shadow"],
  [".a { box-shadow: 0 0 0 1px var(--ink-1), 0 4px 0 var(--ink-1); }", "shadow"],
  [".a { filter: drop-shadow(0 1px 2px var(--ink-1)); }", "shadow"],
  [".a { text-transform: uppercase; }", "uppercase"],
  ["@keyframes mine { to { opacity: 0; } }", "keyframes"],
  ["@keyframes mine { to { opacity: 0; } }", "unread-keyframes"],
  [".a { animation: gone var(--duration-base) both; }", "undefined-keyframes"],
  [".a { animation-name: none, gone; }", "undefined-keyframes"],
  [".a { border: 1px solid var(--ink-1); }", "raw-line"],
  [".a { border-top-width: 0.125rem; }", "raw-line"],
  [".a { border-inline-start: 3px solid; }", "raw-line"],
  [".a { outline: 2px solid var(--ink-1); }", "raw-line"],
  [".a { z-index: 3; }", "raw-layer"],
  [".a { max-width: 48ch; }", "page-size"],
  [".a { grid-template-columns: 220px minmax(0, 1fr); }", "page-size"],
  [".a { top: -3px; }", "page-size"],
  [".a { transition: opacity 120ms ease; }", "raw-motion"],
  ["@media (max-width: 733px) { .a { margin: 0; } }", "breakpoint"],
  ["@media (max-width: 60rem) { .a { margin: 0; } }", "breakpoint"],
  ["@media (width < 700px) { .a { margin: 0; } }", "breakpoint"],
];
for (const [sample, rule] of BAD_CSS) {
  test(`${rule}: ${sample}`, () => {
    assert.ok(rulesFor({ "src/app/bad.css": sample }).includes(rule));
  });
}

test("the dark theme stands in @media screen, so that print keeps the light values", () => {
  const model = readTokenModel(":root { --ink-1: a; } @media screen { [data-theme=\"dark\"] { --ink-1: b; } }");
  assert.deepEqual([model.resolve("--ink-1", "light"), model.resolve("--ink-1", "dark")], ["a", "b"]);
  assert.deepEqual(gate({ [TOKEN_STYLESHEET]: TOKENS.replace(/^\[data-theme.*$/m, "@media screen { $& }") }), []);
  // A token block anywhere else is a component rule like any other.
  assert.deepEqual(rulesFor({ "src/app/a.css": "@media print { [data-theme=\"dark\"] { --mine: #fff; } } .a { color: var(--mine); }" }), ["raw-color"]);
});

test("geometry, keywords, and documented breakpoints are not findings", () => {
  const css = `
    .a { padding: 0 1px; margin: 0 auto; border-radius: 0; line-height: 1; white-space: nowrap; }
    .d { box-shadow: inset 0 -2px var(--ink-1); outline: 0; }
    .e { box-shadow: 0 0 0 2px var(--ink-1); color: oklab(from var(--ink-1) l 0 0); }
    .b { color: currentColor; background: transparent url("/img/#red.png"); font-size: inherit; transition: none; }
    .c { transform: scale(0.97); width: 13px; animation-delay: 0s; z-index: -1; }
    .f { border: var(--hair, 0) solid; border-color: currentColor; border-spacing: 2px; outline-offset: 2px; width: 100%; }
    @media (max-width: 767px) { .a { margin: 0; } }
    @media (min-width: 769px) and (max-width: 1200px) { .a { margin: 0; } }
  `;
  assert.deepEqual(gate({ "src/components/good.css": css }).map(({ rule, sample }) => `${rule} ${sample}`), ["undefined-token var(--hair)"]);
});

test("a component may state its own size; a page takes it from the grid", () => {
  const css = ".a { width: 13rem; }";
  assert.deepEqual(gate({ "src/components/a.css": css, "src/app/styles/shells.css": css }), []);
  assert.deepEqual(rulesFor({ "src/app/styles/routes/a.css": css }), ["page-size"]);
});

test("shared keyframes count as used wherever an animation names them", () => {
  const motion = "@keyframes enter-fade { from { opacity: 0; } }";
  const css = ".a { animation: enter-fade var(--duration-base, 0s) backwards; }";
  assert.deepEqual(rulesFor({ "src/app/styles/motion.css": motion, "src/components/a.css": css }), ["undefined-token"]);
  assert.deepEqual(rulesFor({ "src/app/styles/motion.css": motion }), ["unread-keyframes"]);
});

test("a color defined for the dark theme alone is a gap", () => {
  const css = `${TOKENS}\n[data-theme="dark"] { --ink-9: oklch(0.9 0 0); }`;
  assert.ok(rulesFor({ [TOKEN_STYLESHEET]: css, "src/components/a.css": ".a { color: var(--ink-9); }" }).includes("theme-gap"));
});

const BAD_TSX: [sample: string, rule: RuleId][] = [
  ["<p style={{ marginTop: 13 }} />", "raw-spacing"],
  ['<p style={{ padding: "6px 10px" }} />', "raw-spacing"],
  ["<p style={{ fontWeight: 600 }} />", "raw-font-weight"],
  ['<p style={{ color: "tomato" }} />', "raw-color"],
  ['<p style={{ color: "#b7512b" }} />', "raw-color"],
  ['<path fill="white" />', "raw-color"],
  ['<p style={{ color: "var(--color-text-55)" }} />', "undefined-token"],
  ['<p style={{ display: "flex" }} />', "inline-style"],
];
for (const [sample, rule] of BAD_TSX) {
  test(`${rule}: ${sample}`, () => {
    assert.ok(rulesFor({ "src/components/Bad.tsx": `export const Bad = () => ${sample};` }).includes(rule));
  });
}

/* A style object counts however it reaches the element. */
const BAD_MODULES: [code: string, rule: RuleId][] = [
  ["const s = { fontSize: 11 }; export const A = () => <p style={s} />;", "raw-font-size"],
  ["const s = { padding: 13 }; export const A = () => <p style={s} />;", "raw-spacing"],
  ['const s = { display: "flex" }; export const A = () => <p style={s} />;', "inline-style"],
  ["const s = { title: { padding: 13 } }; export const A = () => <p style={s.title} />;", "raw-spacing"],
  ["const s = { title: { padding: 13 } }; export const A = ({ k }) => <p style={s[k]} />;", "raw-spacing"],
  ["const s = { padding: 13 }; export const A = ({ w }) => <p style={{ ...s, width: w }} />;", "raw-spacing"],
  ["export const A = ({ open }) => <p style={open ? { fontSize: 11 } : undefined} />;", "raw-font-size"],
  ["export const A = ({ open }) => <p style={open && { padding: 13 }} />;", "raw-spacing"],
  ["export const A = ({ a, b }) => <p style={{ padding: a ? 0 : b ? 13 : 0 }} />;", "raw-spacing"],
  ["export const A = () => <p style={{ fontSize: 11 } as React.CSSProperties} />;", "raw-font-size"],
  ["export const A = () => <p style={({ padding: 13 } satisfies React.CSSProperties)} />;", "raw-spacing"],
  ["export const s = { padding: 13 } satisfies React.CSSProperties;", "raw-spacing"],
  ["export const s = { a: { padding: 13 } } as Record<string, CSSProperties>;", "raw-spacing"],
  ["export function s(): React.CSSProperties { return { padding: 13 }; }", "raw-spacing"],
  ["export const s = (): CSSProperties => ({ padding: 13 });", "raw-spacing"],
  ["const s = (on) => { if (on) return { padding: 13 }; return {}; }; export const A = () => <p style={s(1)} />;", "raw-spacing"],
  ["export const A = () => { const s = useMemo(() => ({ padding: 13 }), []); return <p style={s} />; };", "raw-spacing"],
  ["export const A = () => <Tooltip triggerStyle={{ padding: 13 }} />;", "raw-spacing"],
  // Nothing in this file says the object is a style, but type sizes are.
  ["export const label = { fontSize: 11 };", "raw-font-size"],
  ['export const label = { fontFamily: "Georgia" };', "raw-font-family"],
  ["export const A = () => <style>{`.a{font-size:11px}`}</style>;", "raw-font-size"],
  ["export const A = () => <style>{`.a{font-family:Georgia}`}</style>;", "raw-font-family"],
  ["export const A = () => <style>{`.a{color:#fff}`}</style>;", "raw-color"],
  ["export const A = () => <style>{`@media (max-width: 733px) { .a { margin: 0; } }`}</style>;", "breakpoint"],
  ["export const A = ({ c }) => <style>{`.${c} { width: ${c}px; padding: 13px; }`}</style>;", "raw-spacing"],
  ["const css = `.a{padding:13px}`; export const A = () => <style>{css}</style>;", "raw-spacing"],
  ['export const paint = (node) => { node.style.cssText = "font-size: 11px"; };', "raw-font-size"],
];
for (const [code, rule] of BAD_MODULES) {
  test(`${rule}: ${code}`, () => {
    const found = rulesFor({ "src/components/Bad.tsx": code }).filter((candidate) => candidate === rule);
    assert.deepEqual(found, [rule], "reported exactly once");
  });
}

test("a <style> finding points at its line in the component", () => {
  const code = "export const A = () => (\n  <style>{`\n    .a { color: red; }\n    .b { padding: 13px; }\n  `}</style>\n);";
  assert.deepEqual(
    gate({ "src/components/Bad.tsx": code }).map(({ rule, line }) => [rule, line]),
    [["raw-color", 3], ["raw-spacing", 4]],
  );
});

test("computed values and token reads pass in every shape", () => {
  const code = `
    const s = { fontSize: "var(--text-12)", padding: "var(--s-2)" } satisfies React.CSSProperties;
    const chart = { padding: 13, margin: { top: 7 } };
    export const read = ({ size, c }) => [chart, { fontSize: size }, <style>{\`.\${c} { width: \${size}px; color: var(--form-\${c}); }\`}</style>, s];
  `;
  assert.deepEqual(gate({ "src/components/Ok.tsx": code }), []);
});

test("a token read by name from script must exist", () => {
  const read = (name: string) => `
    const readVar = (root, name) => getComputedStyle(root).getPropertyValue(name);
    export const color = (root) => readVar(root, "${name}");
  `;
  assert.deepEqual(rulesFor({ "src/lib/map/style.ts": read("--color-bg") }), ["undefined-token"]);
  assert.deepEqual(rulesFor({ "src/lib/map/style.ts": read("--ink-1") }), []);
  assert.deepEqual(rulesFor({ "src/lib/cli.ts": 'export const dry = process.argv.includes("--dry-run");' }), []);
});

test("runtime values and component-scoped variables are not inline styles", () => {
  const tsx = "export const Bar = ({ w }) => <i style={{ [\"--bar-width\" as string]: `${w}%` }} className=\"bar\" />;";
  assert.deepEqual(gate({ "src/components/Bar.tsx": tsx, "src/components/bar.css": ".bar { width: var(--bar-width); }" }), []);
});

test("a token nothing reads is reported, and so is a color role with no dark value", () => {
  const withExtras = `${TOKENS}\n:root { --status-info: oklch(50% 0.1 260); --text-13: 13px; }`;
  const findings = gate({ [TOKEN_STYLESHEET]: withExtras, "src/app/a.css": ".a { color: var(--status-info); }" });
  assert.deepEqual(
    findings.map(({ rule, sample }) => [rule, sample.split(":")[0]]),
    [
      ["unread-token", "--text-13"],
      ["theme-gap", "--status-info"],
    ],
  );
});

test("a role in the @theme-independent block may keep one value", () => {
  const css = `${TOKENS}\n/* @theme-independent: sits on photos. */\n:root { --overlay-fg: oklch(1 0 0); }`;
  assert.deepEqual(gate({ [TOKEN_STYLESHEET]: css, "src/app/a.css": ".a { color: var(--overlay-fg); }" }), []);
});

test("listing a token on /design-system does not count as using it", () => {
  const css = `${TOKENS}\n:root { --text-13: 13px; }`;
  const page = 'const tokens = ["--text-13"];';
  assert.deepEqual(rulesFor({ [TOKEN_STYLESHEET]: css, "src/app/design-system/page.tsx": page }), ["unread-token"]);
  const example = 'const show = <PlotDot color="var(--text-13)" />;';
  assert.deepEqual(rulesFor({ [TOKEN_STYLESHEET]: css, "src/app/design-system/registry/a.tsx": example }), ["unread-token"]);
});

test("an example on /design-system may not name a token that does not exist", () => {
  assert.deepEqual(rulesFor({ "src/app/design-system/registry/a.tsx": 'const show = <PlotDot color="var(--marc)" />;' }), ["undefined-token"]);
});

test("var() fallbacks are checked like any other value", () => {
  assert.deepEqual(checkDeclaration("color", "var(--ink-1, #000)"), ["raw-color"]);
  assert.deepEqual(checkDeclaration("color", "var(--lead-accent, var(--color-accent))"), []);
});

test("the baseline blocks increases and new files, and only ever goes down", () => {
  const baseline = { "raw-spacing": { "a.css": 3, "gone.css": 2 } };
  const current = countFindings([
    { rule: "raw-spacing", file: "a.css", line: 1, sample: "" },
    { rule: "raw-spacing", file: "new.css", line: 1, sample: "" },
  ]);
  const { regressions, improvements, lowered } = compareWithBaseline(Object.keys(RULES) as RuleId[], current, baseline);
  assert.deepEqual(regressions, [{ rule: "raw-spacing", file: "new.css", count: 1, allowed: 0 }]);
  assert.equal(improvements, 4);
  assert.deepEqual(lowered["raw-spacing"], { "a.css": 1 });
});

test("a rule already at zero cannot be re-recorded; a new rule is recorded once", () => {
  const current = countFindings([
    { rule: "raw-color", file: "a.css", line: 1, sample: "" },
    { rule: "raw-motion", file: "a.css", line: 1, sample: "" },
  ]);
  const { regressions, lowered } = compareWithBaseline(Object.keys(RULES) as RuleId[], current, { "raw-color": {} });
  assert.deepEqual(regressions.map((regression) => regression.rule), ["raw-color", "raw-motion"]);
  assert.deepEqual(lowered["raw-color"], {});
  assert.deepEqual(lowered["raw-motion"], { "a.css": 1 });
});

test("a record raised by hand or started over is caught, and a moved file is not", () => {
  const before = { "raw-line": { "a.css": 2, "b.css": 1 }, shadow: {} };
  assert.deepEqual(raisedSince(before, { "raw-line": { "moved/a.css": 2, "b.css": 1 }, shadow: {}, "new-rule": { "a.css": 9 } }), []);
  assert.deepEqual(raisedSince(before, { "raw-line": { "a.css": 4 }, shadow: {} }), [{ rule: "raw-line", from: 3, to: 4 }]);
  assert.deepEqual(raisedSince(before, { "raw-line": { "a.css": 2 } }), [{ rule: "shadow", from: 0, to: Infinity }]);
});

const BAD_SVG_TYPE: [attribute: string, rule: RuleId][] = [
  ['fontSize="9"', "raw-font-size"],
  ["fontSize={9}", "raw-font-size"],
  ['fontFamily="Georgia"', "raw-font-family"],
  ['fontWeight="600"', "raw-font-weight"],
  ['letterSpacing="2"', "raw-tracking"],
];
for (const [attribute, rule] of BAD_SVG_TYPE) {
  test(`${rule}: <text ${attribute}>`, () => {
    assert.deepEqual(rulesFor({ "src/components/a.tsx": `export const A = () => <text ${attribute}>x</text>;` }), [rule]);
  });
}

test("type from tokens, scaled steps, and a size held between two tokens are not findings", () => {
  assert.deepEqual(
    gate({
      "src/components/a.tsx": 'export const A = ({ size }) => <><text fontSize="var(--text-12)">x</text><text fontSize={size}>x</text></>;',
      "src/components/a.css": ".a { margin: calc(-1 * var(--s-2)); padding-inline: max(var(--s-2), calc(50% - var(--s-2) / 2)); font-size: clamp(var(--text-12), calc(var(--s-2) * 0.8), var(--text-12)); box-shadow: inset 0 -1px 0 var(--ink-1); }",
    }),
    [],
  );
});
