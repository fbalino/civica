import assert from "node:assert/strict";
import { test } from "node:test";

import {
  checkDeclaration,
  compareWithBaseline,
  countFindings,
  runTokenGate,
  type Finding,
  type RuleId,
} from "./token-gate";
import { TOKEN_STYLESHEET } from "./token-model";

const TOKENS = `
:root { --palette-ink-22: oklch(21% 0.04 252); --palette-sand-92: oklch(92% 0.02 92); }
:root { --text-12: 12px; --space-3: 8px; }
:root { --color-text-primary: var(--palette-ink-22); }
[data-theme="dark"] { --color-text-primary: var(--palette-sand-92); }
`;
const CLEAN = ".ok { color: var(--color-text-primary); font-size: var(--text-12); padding: var(--space-3); }";

function gate(files: Record<string, string>): Finding[] {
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
  [".a { color: color-mix(in oklch, var(--color-text-primary) 10%, transparent); }", "color-space"],
  [".a { color: var(--palette-ink-22); }", "palette-leak"],
  [".a { color: var(--color-ink-navy); }", "undefined-token"],
  [".a { font-size: var(--text-11, 11px); }", "undefined-token"],
  [".a { font-size: 11px; }", "raw-font-size"],
  [".a { font-size: .7rem; }", "raw-font-size"],
  [".a { font-size: max(11px, 1em); }", "raw-font-size"],
  [".a { font: 600 14px var(--font-body); }", "raw-font-size"],
  [".a { font-family: Georgia, serif; }", "raw-font-family"],
  [".a { font-weight: 600; }", "raw-font-weight"],
  [".a { line-height: 1.55; }", "raw-leading"],
  [".a { letter-spacing: 0.06em; }", "raw-tracking"],
  [".a { padding: 13px; }", "raw-spacing"],
  [".a { margin: 0 0 14px; }", "raw-spacing"],
  [".a { gap: 0.5rem; }", "raw-spacing"],
  [".a { border-radius: 10px; }", "raw-radius"],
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

test("geometry, keywords, and documented breakpoints are not findings", () => {
  const css = `
    .a { padding: 0 1px; margin: 0 auto; border-radius: 50%; line-height: 1; white-space: nowrap; }
    .b { color: currentColor; background: transparent url("/img/#red.png"); font-size: inherit; transition: none; }
    .c { transform: scale(0.97); width: 13px; animation-delay: 0s; }
    @media (max-width: 767px) { .a { margin: 0; } }
    @media (min-width: 769px) and (max-width: 1200px) { .a { margin: 0; } }
  `;
  assert.deepEqual(gate({ "src/app/good.css": css }), []);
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

test("runtime values and component-scoped variables are not inline styles", () => {
  const tsx = "export const Bar = ({ w }) => <i style={{ [\"--bar-width\" as string]: `${w}%` }} className=\"bar\" />;";
  assert.deepEqual(gate({ "src/components/Bar.tsx": tsx, "src/components/bar.css": ".bar { width: var(--bar-width); }" }), []);
});

test("a token nothing reads is reported, and so is a colour role with no dark value", () => {
  const withExtras = `${TOKENS}\n:root { --color-status-info: oklch(50% 0.1 260); --text-13: 13px; }`;
  const findings = gate({ [TOKEN_STYLESHEET]: withExtras, "src/app/a.css": ".a { color: var(--color-status-info); }" });
  assert.deepEqual(
    findings.map(({ rule, sample }) => [rule, sample.split(":")[0]]),
    [
      ["raw-color", "--color-status-info"],
      ["unread-token", "--text-13"],
      ["theme-gap", "--color-status-info"],
    ],
  );
});

test("a role in the @theme-independent block may keep one value", () => {
  const css = `${TOKENS}\n/* @theme-independent: sits on photos. */\n:root { --color-on-media: var(--palette-sand-92); }`;
  assert.deepEqual(gate({ [TOKEN_STYLESHEET]: css, "src/app/a.css": ".a { color: var(--color-on-media); }" }), []);
});

test("listing a token on /design-system does not count as using it", () => {
  const css = `${TOKENS}\n:root { --text-13: 13px; }`;
  const page = 'const tokens = ["--text-13"];';
  assert.deepEqual(rulesFor({ [TOKEN_STYLESHEET]: css, "src/app/design-system/page.tsx": page }), ["unread-token"]);
});

test("var() fallbacks are checked like any other value", () => {
  assert.deepEqual(checkDeclaration("color", "var(--color-text-primary, #000)"), ["raw-color"]);
  assert.deepEqual(checkDeclaration("color", "var(--lead-accent, var(--color-accent))"), []);
});

test("the baseline blocks increases and new files, and only ever goes down", () => {
  const baseline = { "raw-spacing": { "a.css": 3, "gone.css": 2 } };
  const current = countFindings([
    { rule: "raw-spacing", file: "a.css", line: 1, sample: "" },
    { rule: "raw-spacing", file: "new.css", line: 1, sample: "" },
  ]);
  const { regressions, improvements, lowered } = compareWithBaseline(current, baseline);
  assert.deepEqual(regressions, [{ rule: "raw-spacing", file: "new.css", count: 1, allowed: 0 }]);
  assert.equal(improvements, 4);
  assert.deepEqual(lowered["raw-spacing"], { "a.css": 1 });
});

test("a rule already at zero cannot be re-recorded; a new rule is recorded once", () => {
  const current = countFindings([
    { rule: "raw-color", file: "a.css", line: 1, sample: "" },
    { rule: "raw-motion", file: "a.css", line: 1, sample: "" },
  ]);
  const { regressions, lowered } = compareWithBaseline(current, { "raw-color": {} });
  assert.deepEqual(regressions.map((regression) => regression.rule), ["raw-color", "raw-motion"]);
  assert.deepEqual(lowered["raw-color"], {});
  assert.deepEqual(lowered["raw-motion"], { "a.css": 1 });
});
