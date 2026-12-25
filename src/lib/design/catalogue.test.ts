import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { COLOR_FAMILIES, VALUE_FAMILIES } from "@/app/design-system/tokens/families";
import { readProps } from "./catalogue";
import { readRegistryGroups } from "./registry-source";
import { readTokenModel, TOKEN_STYLESHEET } from "./token-model";

const tokens = readTokenModel(readFileSync(TOKEN_STYLESHEET, "utf8"));

test("every token stands in exactly one family of /design-system/tokens", () => {
  const families = [...COLOR_FAMILIES, ...Object.values(VALUE_FAMILIES)];
  const wrong = [...tokens.light.keys()].filter((name) => families.filter(({ match }) => match.test(name)).length !== 1);
  assert.deepEqual(wrong, []);
  assert.deepEqual(families.filter(({ match }) => ![...tokens.light.keys()].some((name) => match.test(name))).map(({ title }) => title), []);
});

test("layers, times, and tracks of the grid each say what they are for", () => {
  const silent = [...tokens.light.keys()].filter((name) => /^--(?:z|duration|ease|page|rail|plate|context)(?:-|$)/.test(name) && !tokens.notes.has(name));
  assert.deepEqual(silent, []);
});

test("a note belongs to the token on its own line", () => {
  const model = readTokenModel(":root {\n  /* about both */\n  --a: 1; /* first */\n  --b: 2;\n  /* about c */\n  --c: 3;\n}");
  assert.deepEqual([...model.notes], [["--a", "first"]]);
});

test("the registry is read with the group each entry stands in", () => {
  const text = `export const g = { id: "g", title: "G", intro: "All.", entries: [{ name: "Tag", covers: ["Tags"], file: "a.tsx", purpose: "Names.", rule: "Short.", examples: [{ name: "not an entry" }] }] };`;
  const { groups, parts } = readRegistryGroups([{ path: "src/app/design-system/registry/g.tsx", text }]);
  assert.deepEqual(groups, [{ id: "g", title: "G", intro: "All." }]);
  assert.deepEqual(parts.map(({ name, group, covers, shown }) => ({ name, group, covers, shown })), [{ name: "Tag", group: "g", covers: ["Tags"], shown: true }]);
});

test("properties come from a component's own types", () => {
  const part = (name: string, file: string) => ({ name, file, covers: [], purpose: "", group: "", shown: true, at: { file, line: 1 } });
  const { Button, BarList, Popover } = readProps(process.cwd(), [
    part("Button", "src/components/editorial/Button.tsx"),
    part("Popover", "src/components/editorial/Popover.tsx"),
    part("BarList", "src/components/charts/distribution/BarList.tsx"),
  ]);
  const prop = (of: typeof Button, name: string) => of.props.find((entry) => entry.name === name);
  assert.equal(prop(Button, "size")?.default, '"md"');
  assert.equal(prop(Button, "size")?.type, '"md" | "sm"');
  assert.equal(prop(Button, "href")?.required, undefined);
  assert.equal(Button.attributes, true);
  assert.equal(prop(Button, "onClick"), undefined);
  assert.equal(prop(Popover, "label")?.required, true);
  assert.match(prop(Popover, "label")?.note ?? "", /screen reader/);
  assert.equal(BarList.figure, true);
  assert.equal(prop(BarList, "title"), undefined);
});

test("the order files are read in changes nothing", () => {
  const files = [
    ["Sheet", "src/components/editorial/Sheet.tsx"],
    ["Plate", "src/components/Plate.tsx"],
    ["ChartFigure", "src/components/charts/ChartFigure.tsx"],
    ["DefinitionRows", "src/components/editorial/DefinitionRows.tsx"],
    ["SourceDot", "src/components/SourceDot.tsx"],
  ].map(([name, file]) => ({ name, file, covers: [], purpose: "", group: "", shown: true, at: { file, line: 1 } }));
  assert.deepEqual(readProps(process.cwd(), files), readProps(process.cwd(), [...files].reverse()));
});
