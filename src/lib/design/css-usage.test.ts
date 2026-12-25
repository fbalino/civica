import assert from "node:assert/strict";
import { test } from "node:test";

import { analyzeCssUsage, pruneClasses, selectorClasses } from "./css-usage";

function analyze(files: Record<string, string>) {
  return analyzeCssUsage({ files: Object.keys(files), read: (file) => files[file] });
}

const LAYOUT = `import "./globals.css"; export default function Layout() { return <body className="shell" />; }`;

test("a class no code names is unused; a named one is not", () => {
  const report = analyze({
    "src/app/layout.tsx": LAYOUT,
    "src/app/globals.css": ".shell{} .ghost-card{}",
  });
  assert.deepEqual(report.unused, [{ stylesheet: "src/app/globals.css", className: "ghost-card" }]);
});

test("names built from a prefix, a numbered stem, or a suffix stay alive", () => {
  const report = analyze({
    "src/app/layout.tsx": LAYOUT,
    "src/app/globals.css":
      ".shell{} .badge--sage{} .role--rank2{} .card--open{} .card-header{}",
    "src/app/page.tsx":
      'const base = "card"; export default () => <i className={`badge--${tone} role--rank${n} ${base}--open`} />;',
  });
  assert.deepEqual(
    report.unused.map((finding) => finding.className),
    ["card-header"],
  );
});

test("comments and test files do not keep a class alive", () => {
  const report = analyze({
    "src/app/layout.tsx": `// .old-panel used to live here\n${LAYOUT}`,
    "src/app/globals.css": ".shell{} .old-panel{}",
    "src/app/panel.test.tsx": 'const x = "old-panel";',
  });
  assert.equal(report.unused[0]?.className, "old-panel");
});

test("CSS for a component no route imports is misplaced in a live stylesheet only", () => {
  const files = {
    "src/app/layout.tsx": LAYOUT,
    "src/app/globals.css": ".shell{} .lab-chart{}",
    "src/components/LabChart.tsx": 'export const LabChart = () => <i className="lab-chart" />;',
  };
  assert.deepEqual(analyze(files).misplaced, [
    { stylesheet: "src/app/globals.css", className: "lab-chart" },
  ]);

  const scoped = analyze({
    ...files,
    "src/app/globals.css": ".shell{}",
    "src/components/lab-chart.css": ".lab-chart{}",
    "src/components/LabChart.tsx": `import "./lab-chart.css"; ${files["src/components/LabChart.tsx"]}`,
  });
  assert.deepEqual([...scoped.unused, ...scoped.misplaced], []);
});

test("a route using a class from a stylesheet it never loads is uncovered", () => {
  const files = {
    "src/app/layout.tsx": LAYOUT,
    "src/app/globals.css": ".shell{}",
    "src/app/compare/page.tsx": 'import { Row } from "@/components/Row"; export default Row;',
    "src/app/data/page.tsx": 'import "@/components/row.css"; import { Row } from "@/components/Row"; export default Row;',
    "src/components/Row.tsx": 'export const Row = () => <i className="party-row" />;',
    "src/components/row.css": ".party-row{}",
  };
  assert.deepEqual(analyze(files).uncovered, [
    { entry: "src/app/compare/page.tsx", className: "party-row", definedIn: ["src/components/row.css"] },
  ]);
});

test("a class written in a className that no stylesheet names is undefined", () => {
  const page = `export default function Page({ open, tone, extra }) {
    return <main className="shell gone-1">
      <i className={\`gone-2 badge--\${tone} \${open ? "gone-3" : "shell"}\`} />
      <i className={["shell", open && "gone-4", extra].filter(Boolean).join(" ")} />
      <Menu triggerClassName={extra ?? "gone-5"} data-kind="not-a-class" />
      <i className={open === "not-a-class" ? "shell" : undefined} />
    </main>;
  }`;
  const report = analyze({ "src/app/layout.tsx": LAYOUT, "src/app/globals.css": ".shell{} .badge--sage{}", "src/app/page.tsx": page });
  assert.deepEqual(report.undefined.map(({ className }) => className), ["gone-1", "gone-2", "gone-3", "gone-4", "gone-5"]);
});

test("a class a selector only looks for, as in :has(), is named", () => {
  const report = analyze({ "src/app/layout.tsx": LAYOUT, "src/app/globals.css": ".shell:not(:has(.is-wide)){}", "src/app/page.tsx": 'export default () => <i className="is-wide" />;' });
  assert.deepEqual(report.undefined, []);
});

test("stylesheets reached through a parent layout or a CSS @import count as loaded", () => {
  const report = analyze({
    "src/app/layout.tsx": LAYOUT,
    "src/app/globals.css": '@import "./styles/base.css" layer(base);',
    "src/app/styles/base.css": ".shell{} .deep-card{}",
    "src/app/a/b/page.tsx": 'export default () => <i className="deep-card" />;',
  });
  assert.deepEqual([...report.unused, ...report.misplaced, ...report.uncovered], []);
});

test("classes inside :not() do not make a selector depend on them", () => {
  assert.deepEqual(selectorClasses(".prose a:not(.btn):hover"), ["prose"]);
});

test("pruning drops dead selectors, their notes and empty at-rules, and keeps the rest", () => {
  const css = `/* Live card. */
.card { color: red; }

/* Dead note. */
.ghost { color: blue; }

.card h2,
.ghost h2 { margin: 0; }

@media (max-width: 768px) {
  .ghost { display: none; }
}
`;
  const pruned = pruneClasses(css, new Set(["ghost"]));
  assert.match(pruned, /Live card/);
  assert.match(pruned, /\.card h2 \{ margin: 0; \}/);
  assert.doesNotMatch(pruned, /ghost|Dead note|@media/);
});
