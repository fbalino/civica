import assert from "node:assert/strict";
import { test } from "node:test";
import type { Element, Root } from "hast";

import { FOLD_TAG, rehypeFolds, type FoldOptions } from "./rehype-folds";

const el = (tagName: string, text: string, id?: string): Element => ({ type: "element", tagName, properties: id ? { id } : {}, children: [{ type: "text", value: text }] });
const long = (count: number) => Array.from({ length: count }, () => "word").join(" ");

function fold(children: Element[], options: FoldOptions): Element[] {
  const tree: Root = { type: "root", children };
  (rehypeFolds as unknown as (options: FoldOptions) => (tree: Root) => void)(options)(tree);
  return tree.children as Element[];
}
const text = (nodes: readonly unknown[]) => JSON.stringify(nodes).match(/"value":"([^"]*)"/g)?.join("|");

test("a long section keeps its start and folds the rest, with every word still there", () => {
  const before = [el("p", "Opening"), el("h2", "Sources", "sources"), el("p", "First"), el("p", long(150)), el("h3", "Detail", "detail"), el("p", "End")];
  const after = fold(structuredClone(before), { keep: 1 });
  assert.deepEqual(after.map(({ tagName }) => tagName), ["p", "h2", "p", FOLD_TAG]);
  assert.equal(after[3].properties.subject, "Sources");
  assert.equal(after[3].properties.words, 152);
  assert.equal(text(after), text(before));
});

test("a short section, and one named open, stay whole", () => {
  const section = [el("h2", "Short", "short"), el("p", "One"), el("p", "Two")];
  assert.equal(fold(section, { keep: 1 }).length, 3);
  const named = [el("h2", "Long", "long"), el("p", "One"), el("p", long(300))];
  assert.equal(fold(named, { keep: 1, open: ["long"] }).length, 3);
});

test("a list introduced by a colon is not cut from its sentence", () => {
  const after = fold([el("h2", "Steps", "steps"), el("p", "Three steps:"), el("ol", "one two"), el("p", long(200))], { keep: 1 });
  assert.deepEqual(after.map(({ tagName }) => tagName), ["h2", "p", "ol", FOLD_TAG]);
});
