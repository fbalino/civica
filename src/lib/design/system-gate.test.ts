import assert from "node:assert/strict";
import { test } from "node:test";

import { runSystemGate, type SystemRule } from "./system-gate";

const REGISTRY = "src/app/design-system/registry/actions.tsx";
const entry = (fields: string) => `export const actions = { id: "actions", title: "Buttons", intro: "To press.", entries: [${fields}] };`;
const button = `{ name: "Button", file: "src/components/editorial/Button.tsx", purpose: "To press.", rule: "One.", examples: [{ state: "a", show: null }] }`;

const CLEAN: Record<string, string> = {
  [REGISTRY]: entry(button),
  "src/components/editorial/Button.tsx": "export function Button() { return <button className={`btn`} />; }",
  "src/app/page.tsx": `import { Button } from "@/components/editorial/Button"; export default function Page() { return <Button />; }`,
};

const gate = (files: Record<string, string>) =>
  runSystemGate(Object.entries({ ...CLEAN, ...files }).map(([path, text]) => ({ path, text }))).findings;
const rulesFor = (files: Record<string, string>) => gate(files).map(({ rule }) => rule);

test("a page made of registered parts passes", () => {
  assert.deepEqual(gate({}), []);
});

const uses = (name: string, from: string) => `import { ${name} } from "${from}"; export default function Page() { return <${name} />; }`;

test("a shared component that is not registered is found where it is defined", () => {
  const [finding, ...rest] = gate({
    "src/components/editorial/Ribbon.tsx": "\nexport function Ribbon() { return <p />; }",
    "src/app/about/page.tsx": uses("Ribbon", "@/components/editorial/Ribbon"),
  });
  assert.deepEqual(rest, []);
  assert.deepEqual([finding.rule, finding.file, finding.line], ["unregistered", "src/components/editorial/Ribbon.tsx", 2]);
});

test("a form the chart kit publishes needs an entry before any page uses it", () => {
  assert.deepEqual(
    rulesFor({
      "src/components/charts/time/Clock.tsx": "export function Clock() { return <p />; }",
      "src/components/charts/time/index.ts": 'export { Clock } from "./Clock";',
    }),
    ["unregistered"],
  );
});

test("a component is followed through the file that re-exports it, and through dynamic()", () => {
  const Clock = "export const Clock = memo(function Clock() { return <p />; });";
  assert.match(
    gate({
      "src/components/sources/Clock.tsx": Clock,
      "src/components/sources/index.ts": 'export { Clock as Watch } from "./Clock";',
      "src/app/about/page.tsx": uses("Watch", "@/components/sources"),
    })[0].sample,
    /^Clock, used in src\/app\/about/,
  );
  assert.deepEqual(
    rulesFor({ "src/components/sources/Clock.tsx": Clock, "src/app/about/page.tsx": 'const Clock = dynamic(() => import("@/components/sources/Clock").then((m) => m.Clock));' }),
    ["unregistered"],
  );
});

test("a part used only inside its own folder is private", () => {
  assert.deepEqual(
    gate({
      "src/components/editorial/Spine.tsx": "export function Spine() { return <p />; }",
      "src/components/editorial/Button.tsx": 'import { Spine } from "./Spine"; export function Button() { return <Spine />; }',
    }),
    [],
  );
});

test("a component of one feature becomes shared when a second area uses it", () => {
  const files = {
    "src/components/parties/PartyName.tsx": "export function PartyName() { return <p />; }",
    "src/app/parties/page.tsx": uses("PartyName", "@/components/parties/PartyName"),
  };
  assert.deepEqual(gate(files), []);
  assert.deepEqual(rulesFor({ ...files, "src/app/(reader)/leaders/page.tsx": uses("PartyName", "@/components/parties/PartyName") }), ["unregistered"]);
});

const BAD_ENTRIES: [entry: string, sample: RegExp][] = [
  [button.replace("Button.tsx", "Gone.tsx"), /does not exist/],
  [button.replace('name: "Button"', 'name: "Knob"'), /does not export Knob/],
  [button.replace('name: "Button"', 'name: "Button", covers: ["Knob"]'), /does not export Knob/],
  [button.replace(/examples: \[.*\] \}$/, "examples: [] }"), /no example/],
  [`${button}, ${button}`, /registered twice/],
];
for (const [fields, sample] of BAD_ENTRIES) {
  test(`registry-entry: ${sample}`, () => {
    assert.ok(gate({ [REGISTRY]: entry(fields) }).some((finding) => finding.rule === "registry-entry" && sample.test(finding.sample)));
  });
}

test("unregistered: a default export is a component like any other", () => {
  const files = {
    "src/components/editorial/Knob.tsx": "function Knob() { return <i />; }\nexport default Knob;",
    "src/app/about/page.tsx": 'import Dial from "@/components/editorial/Knob"; export const page = Dial;',
  };
  assert.ok(gate(files).some(({ rule, sample }) => rule === "unregistered" && sample.startsWith("Knob")));
});

test("an entry may say where on the site it stands instead of showing it", () => {
  assert.deepEqual(gate({ [REGISTRY]: entry(button.replace(/examples: \[.*\] \}$/, 'seenAt: "On every page.", examples: [] }')) }), []);
});

const BAD_PARTS: [jsx: string, rule: SystemRule][] = [
  ["<svg><circle cx={x} cy={y} r={3} /></svg>", "chart-outside-kit"],
  ["<svg><path d={line(points)} /></svg>", "chart-outside-kit"],
  ["<svg>{rows.map((row) => <rect key={row.id} width={row.share} />)}</svg>", "chart-outside-kit"],
  ["<canvas ref={ref} />", "chart-outside-kit"],
  ["<i style={{ width: `${share}%` }} />", "chart-outside-kit"],
  ['<i style={{ "--share": `${share}%` }} />', "chart-outside-kit"],
  ["<select />", "hand-made"],
  ["<table />", "hand-made"],
  ["<details open />", "hand-made"],
  ['<input type="checkbox" />', "hand-made"],
  ['<input type={"search"} />', "hand-made"],
  ['<div role="dialog" />', "hand-made"],
  ['<ul role="listbox" />', "hand-made"],
  ['<a className="btn btn--primary" href="/" />', "hand-made"],
  ["<a className={`btn ${kind}`} href='/' />", "hand-made"],
  ['<div role={open ? "dialog" : undefined} />', "hand-made"],
  ['<div popover="auto" />', "hand-made"],
  ['<button type="button" onClick={go}>Go</button>', "plain-button"],
  ["<svg><motion.path d={line(points)} /></svg>", "chart-outside-kit"],
  ["<i style={{ transform: `scaleX(${share})` }} />", "chart-outside-kit"],
  ['<i style={{ width: share + "%" }} />', "chart-outside-kit"],
  ["<i style={{ width: pct(share) }} />", "chart-outside-kit"],
  ["<i style={{ height: share * 2 }} />", "chart-outside-kit"],
  ["<i style={{ flexGrow: share }} />", "chart-outside-kit"],
  ["<svg><rect {...mark} /></svg>", "chart-outside-kit"],
  ['<svg><g transform={`translate(${x} 0)`}><rect width="4" height="4" /></g></svg>', "chart-outside-kit"],
  ['<div role="button" tabIndex={0} onClick={go}>Go</div>', "hand-made"],
  ['<div role="table"><div role="row" /></div>', "hand-made"],
  ["<i style={{ background: `conic-gradient(red ${share}turn, blue 0)` }} />", "chart-outside-kit"],
];
for (const [jsx, rule] of BAD_PARTS) {
  test(`${rule}: ${jsx}`, () => {
    assert.deepEqual(rulesFor({ "src/components/parties/Bad.tsx": `const pct = (n) => \`\${n}%\`;\nexport function Bad() { return ${jsx}; }` }), [rule]);
  });
}

test("one drawing is one finding for its groups and labels, and one bar for its lengths", () => {
  const code = "export function Bad() { return <><svg><g transform={at(x)}><text x={x}>a</text></g></svg><i style={{ left: `${x}%`, width: `${share}%` }} /></>; }";
  assert.deepEqual(rulesFor({ "src/components/parties/Bad.tsx": code }), ["chart-outside-kit", "chart-outside-kit"]);
});

test("a drawing library outside the kit is a chart outside the kit", () => {
  const code = 'import { geoPath } from "d3-geo";';
  assert.deepEqual(rulesFor({ "src/components/atlas/Map.tsx": code }), ["chart-outside-kit"]);
  assert.deepEqual(gate({ "src/components/charts/world/Map.tsx": code }), []);
});

test("icons, kit drawings, tests, and plain inputs are not findings", () => {
  assert.deepEqual(
    gate({
      "src/components/parties/Icon.tsx": 'export function Icon({ open }) { return <svg><path d={open ? "M0 0L4 4" : "M4 0L0 4"} /><rect x="1" width={8} /></svg>; }',
      "src/components/charts/time/Line.tsx": "function Line() { return <svg><path d={d} /></svg>; }",
      "src/components/parties/Icon.test.tsx": "render(<table />);",
      "src/components/parties/Place.tsx": 'export function Place() { return <input type="hidden" style={{ left: x, width: size, height: open ? "100%" : undefined, flexGrow: 1 }} />; }',
    }),
    [],
  );
});

const BAD_CSS: [css: string, sample: RegExp][] = [
  [".org-badge { color: inherit; }", /^\.org-badge: use Tag/],
  [".party__tooltip:hover { color: inherit; }", /use Tooltip/],
  ["@media print { .page-eyebrow { color: inherit; } }", /no label stands above/],
  [".sign-in .btn { color: inherit; }", /use Button/],
];
for (const [css, sample] of BAD_CSS) {
  test(`duplicate-class: ${css}`, () => {
    const [finding] = gate({ "src/app/styles/routes/a.css": css });
    assert.equal(finding?.rule, "duplicate-class");
    assert.match(finding.sample, sample);
  });
}

test("a class counts once, only where it is styled, and never where the component lives", () => {
  assert.equal(gate({ "src/app/styles/routes/a.css": ".x-chip { color: inherit; } .x-chip:hover { color: inherit; } .x-chip .name { color: inherit; } .y:has(.z-chip) { color: inherit; }" }).length, 1);
  assert.deepEqual(gate({ "src/app/styles/controls.css": ".btn { color: inherit; }", "src/components/charts/charts.css": ".chart-legend { color: inherit; }" }), []);
});

test("one name for two components is a finding", () => {
  assert.deepEqual(rulesFor({ "src/components/parties/Button.tsx": "export function Button() { return <p />; }" }), ["duplicate-name"]);
});

test("a block copied into a second stylesheet is a finding, whatever the order of its lines", () => {
  const css = (selector: string, lines: string[]) => `${selector} { ${lines.map((line) => `${line};`).join(" ")} }`;
  const lines = ["margin: 0", "color: var(--ink-1)", "display: grid", "gap: var(--s-2)", "font-size: var(--text-14)"];
  const files = { "src/components/a.css": css(".a", lines), "src/components/b.css": css(".b", [...lines].reverse()) };
  assert.deepEqual(rulesFor(files), ["copied-style"]);
  assert.deepEqual(rulesFor({ ...files, "src/components/b.css": css(".b", lines.slice(1)) }), []);
});

test("a reason for an element that is gone is reported", () => {
  const { staleReasons } = runSystemGate([]);
  assert.ok(staleReasons.includes("src/components/MobileNav.tsx: details"));
});
