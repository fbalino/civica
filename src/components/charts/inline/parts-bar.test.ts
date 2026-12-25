import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import test from "node:test";

import { parse } from "node-html-parser";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { readSection } from "@/lib/almanac/read";
import { rowOf } from "@/lib/almanac/rows";
import { PartsBar } from "./PartsBar";

/** The key of a composition the Factbook prints (public domain): color of the mark, and the words of its line. */
function keyOf(name: string, text: string) {
  const row = rowOf(readSection("people", { [name]: { text } })[0]);
  assert.equal(row.kind, "composition");
  if (row.kind !== "composition") throw new Error("not a composition");
  const html = parse(renderToStaticMarkup(createElement(PartsBar, { parts: row.parts, whole: row.whole })));
  return html.querySelectorAll("li").map((line) => ({ color: line.querySelector(".chart-key")!.getAttribute("style")!, words: line.textContent.replace(/\s+/g, " ").trim() }));
}
const FRANCE = "Roman Catholic 47%, Muslim 4%, Protestant 2%, Buddhist 2%, Orthodox 1%, Jewish 1%, other 1%, none 33%, unspecified 9% (2021 est.)";
const KENYA = "Kikuyu 17.1%, Luhya 14.3%, Kalenjin 13.4%, Luo 10.7%, Kamba 9.8%, Somali 5.8%, Kisii 5.7%, Mijikenda 5.2%, Meru 4.2%, Maasai 2.5%, Turkana 2.1%, non-Kenyan 1%, other 8.2% (2019 est.)";
const SWITZERLAND = "Roman Catholic 34.4%, Protestant 22.5%, other Christian 5.7%, Muslim 5.4%, other 1.5%, none 29.4%, unspecified 1.1% (2020 est.)";

test("a key gives each color one line, however many parts there are", () => {
  for (const [name, text] of [["Religions", FRANCE], ["Ethnic groups", KENYA], ["Religions", SWITZERLAND]]) {
    const colors = keyOf(name, text).map(({ color }) => color);
    assert.equal(new Set(colors).size, colors.length, text);
  }
});

test("no religion is an answer, 'other Christian' a group, and only what nobody names is pale", () => {
  const france = keyOf("Religions", FRANCE);
  assert.match(france[1].words, /^None ?33%$/i);
  assert.match(france.at(-1)!.words, /^unspecified 9%, other 1%$/i);
  assert.match(france.at(-1)!.color, /--mark-soft/);
  assert.ok(keyOf("Religions", SWITZERLAND).some(({ words, color }) => /^other Christian ?5\.7%$/i.test(words) && !/--mark/.test(color)));
});

test("named groups past the last color stand together, each with its value", () => {
  const kenya = keyOf("Ethnic groups", KENYA);
  assert.deepEqual(kenya.slice(-2).map(({ words }) => words), ["Meru 4.2%, Maasai 2.5%, Turkana 2.1%, non-Kenyan 1%", "other 8.2%".replace(" 8", "8")]);
});
