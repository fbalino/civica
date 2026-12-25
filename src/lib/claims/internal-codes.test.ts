import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

import {
  ATLAS_LAYER_DESCRIPTION,
  ATLAS_LAYER_MISSINGNESS,
} from "@/lib/atlas/map-layers";
import { replicationPackage } from "@/lib/content/site-state";
import { extractPublicNumericTextFragments } from "./public-numeric-claims";

/** Task and decision identifiers of the internal plan, e.g. "DAT-005". */
const INTERNAL_CODE =
  /\b(?:APR|ATL|BRD|CLM|DAT|EXP|GOV|IDX|OPS|PLT|PUL|QA|SEC)-D?\d{2,3}\b/;

const READER_SOURCES = [
  "src/app/**/*.tsx",
  "src/components/**/*.tsx",
  "content/*.md",
];
/** Signed-in tools used by the project's own reviewers. */
const INTERNAL_TOOLS = /^src\/app\/(?:\(admin\)|\(coding\)|\(coding-auth\)|admin|api)\//;

test("the matcher recognises internal codes and leaves ordinary terms alone", () => {
  assert.match("the checked DAT-005 snapshot", INTERNAL_CODE);
  assert.match("Owner IDX-024 / QA-020", INTERNAL_CODE);
  for (const ordinary of ["COVID-19", "CC-BY-4.0", "ISO-3166", "GPT-5"]) {
    assert.doesNotMatch(ordinary, INTERNAL_CODE);
  }
});

const readerCopy = READER_SOURCES.flatMap((pattern) => globSync(pattern))
  .filter((file) => !INTERNAL_TOOLS.test(file))
  .flatMap((file) =>
    extractPublicNumericTextFragments({
      file,
      surface: file,
      source: readFileSync(file, "utf8"),
      kind: file.endsWith(".md") ? "markdown" : "typescript",
    }),
  );
const offenders = (pattern: RegExp) =>
  readerCopy
    .filter(({ fragment }) => pattern.test(fragment))
    .map(({ file, line, fragment }) => `${file}:${line} ${fragment.slice(0, 120)}`);

test("no internal task code is printed in reader copy", () => {
  assert.deepEqual(offenders(INTERNAL_CODE), []);
});

test("no page claims a system status that nothing measures", () => {
  assert.deepEqual(offenders(/all systems (?:operational|normal)/i), []);
});

test("map notes speak of countries, not of map eligibility", () => {
  for (const note of [
    ...Object.values(ATLAS_LAYER_DESCRIPTION),
    ...Object.values(ATLAS_LAYER_MISSINGNESS),
  ]) {
    assert.doesNotMatch(note, /eligible/);
  }
});

test("the replication page prints status, not plan codes", () => {
  for (const component of replicationPackage.components) {
    assert.doesNotMatch(component.whatRemains, INTERNAL_CODE);
    assert.doesNotMatch(component.whatRemains, /\bG\d\b/);
  }
  const page = readFileSync(
    "src/app/(reader)/civica-index/replication/page.tsx",
    "utf8",
  );
  assert.doesNotMatch(page, /\.owner\b/);
});
