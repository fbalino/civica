/**
 * EXP-032: a constitution reads the same on the country's own tab and in the
 * Constitution Explorer, and the tab does not repeat the country's name.
 *
 * Source-based guard (no DB), so that neither page drifts to a reader of its own.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const TAB = "src/app/(reader)/country/[slug]/constitution/page.tsx";
const EXPLORER = "src/app/constitution/[country]/page.tsx";
const READER = "src/components/constitution/ConstitutionReader.tsx";
const ISLAND = "src/components/constitution/ConstitutionHashFocus.tsx";
const read = (path: string) => readFileSync(path, "utf8");

test("the tab and the Explorer draw one shared reader, inside the shared page grid", () => {
  for (const page of [TAB, EXPLORER]) {
    assert.match(read(page), /<ConstitutionReader\b/, page);
    assert.doesNotMatch(read(page), /buildConstitutionOutline|dangerouslySetInnerHTML/, page);
  }
  assert.match(read(TAB), /className="page"/);
  assert.doesNotMatch(read(TAB), /editorial-page--full/);
});

test("the text is drawn on the server and never crosses into a client component as data", () => {
  const reader = read(READER);
  assert.doesNotMatch(reader, /^"use client"/);
  assert.match(reader, /<ConstitutionReaderBody sections=\{outline\.sections\} \/>/);
  assert.doesNotMatch(reader, /<Constitution(?:Guide|Margin)[^>]*(?:sections|articles)=/);
});

test("no heading on the tab repeats the country's name", () => {
  // The masthead's <h1> already carries it.
  assert.doesNotMatch(read(TAB), /Constitution of \{jurisdiction\.name\}/);
  assert.doesNotMatch(read(TAB), /available for \{jurisdiction\.name\}/);
});

test("the island that moves the focus takes no props", () => {
  assert.match(read(ISLAND), /export function ConstitutionHashFocus\(\)/);
});
