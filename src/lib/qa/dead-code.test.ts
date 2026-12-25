import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { compareDeadCode, findDeadCode, type DeadCodeBaseline } from "./dead-code";
import { buildModuleGraph, readModuleGraph, siteModules } from "./module-graph";

const graph = buildModuleGraph(
  new Map([
    [
      "src/app/page.tsx",
      'import { Hero } from "@/components/Hero";\nimport type { Tone } from "@/lib/tone";\nexport default function Page() { return Hero; }\n',
    ],
    [
      "src/components/Hero.tsx",
      'export const Hero = helper();\nexport function helper() { return import("./Late"); }\nexport const leftover = 1;\n',
    ],
    ["src/components/Late.tsx", "export default function Late() {}\nexport const anything = 1;\n"],
    ["src/components/Orphan.tsx", 'import "./OrphanChild";\nexport const Orphan = 1;\n'],
    ["src/components/OrphanChild.tsx", "export const OrphanChild = 1;\n"],
    ["src/components/Orphan.test.tsx", 'import { Orphan } from "./Orphan";\nvoid Orphan;\n'],
    ["src/lib/tone.ts", 'export type Tone = "calm";\nexport type Mood = "loud";\n'],
    [
      "scripts/run-all.ts",
      'spawn("tsx", ["--test-reporter=./scripts/reporter.ts", "scripts/child.ts"]);\n',
    ],
    ["scripts/reporter.ts", "export default function report() {}\n"],
    ["scripts/child.ts", "export {};\n"],
    ["scripts/forgotten.ts", "export {};\n"],
  ]),
);

test("finds modules nothing reaches, even when a test or another dead module imports them", () => {
  assert.deepEqual(findDeadCode(graph, { all: "tsx scripts/run-all.ts" }), {
    modules: [
      "scripts/forgotten.ts",
      "src/components/Orphan.tsx",
      "src/components/OrphanChild.tsx",
    ],
    exports: ["src/components/Hero.tsx#leftover", "src/lib/tone.ts#Mood"],
  });
});

test("the site reaches lazy imports but not scripts or orphans", () => {
  assert.deepEqual([...siteModules(graph)].sort(), [
    "src/app/page.tsx",
    "src/components/Hero.tsx",
    "src/components/Late.tsx",
    "src/lib/tone.ts",
  ]);
});

test("new dead code fails while a baseline entry that came back to life only asks to be removed", () => {
  assert.deepEqual(
    compareDeadCode(
      { modules: ["src/old.ts", "src/new.ts"], exports: ["src/a.ts#fresh"] },
      { modules: { "src/old.ts": "kept", "src/used-again.ts": "kept" }, exports: ["src/a.ts#gone"] },
    ),
    {
      added: { modules: ["src/new.ts"], exports: ["src/a.ts#fresh"] },
      resolved: { modules: ["src/used-again.ts"], exports: ["src/a.ts#gone"] },
    },
  );
});

test("the repository has no dead code outside the baseline", () => {
  const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const baseline = readJson("scripts/dead-code-baseline.json") as DeadCodeBaseline;
  const found = findDeadCode(readModuleGraph(process.cwd()), readJson("package.json").scripts);
  assert.deepEqual(
    compareDeadCode(found, baseline).added,
    { modules: [], exports: [] },
    "delete the new dead code, or see scripts/validate-dead-code.ts",
  );
  for (const [file, reason] of Object.entries(baseline.modules)) {
    assert.ok(reason.length > 10, `${file} needs a reason to stay`);
  }
});
