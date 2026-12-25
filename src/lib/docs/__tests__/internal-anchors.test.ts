import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

const FILES = globSync("{src,content}/**/*.{ts,tsx,md}").filter((file) => !/\.test\.|__tests__|__fixtures__|security-cases|seo\/jsonld/.test(file));
const TEXT = new Map(FILES.map((file) => [file, readFileSync(file, "utf8")]));
const ALL = [...TEXT.values()].join("\n");

/** An id a page prints: an attribute, a field of a list of sections, or the mark after a heading in Markdown. */
const isPrinted = (id: string) => [`id="${id}"`, `id: "${id}"`, `Id="${id}"`, `{#${id}}`, `anchor: "${id}"`, `"${id}":`].some((form) => ALL.includes(form));

/** The Almanac makes its ids from the Factbook's own words: `every-place.test.ts` follows its links. */
const isAlmanac = (id: string) => id.includes("--");

/** `"/licensing#reuse"`, `href="#record"`, and `` `/country/${slug}/civica-data#leaders` ``. A link whose anchor is worked out is not one of these. */
const LINK = /["'`(](?:\/[\w${}./:-]*)?#([a-z][\w-]*)["'`)]/g;

test("every written link to a part of a page names a part that exists", () => {
  const dead = [...TEXT].flatMap(([file, text]) => [...text.matchAll(LINK)].filter(([whole, id]) => /[a-z]-|\/|href/.test(whole) && !isAlmanac(id) && !isPrinted(id)).map(([whole]) => `${file}: ${whole}`));
  assert.deepEqual(dead, []);
});
