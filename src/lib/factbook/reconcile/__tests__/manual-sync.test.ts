import assert from "node:assert/strict";
import test from "node:test";

import { FACTBOOK_SYNC_SOURCES, parseFactbookSyncArgs } from "../manual-sync";

function options(...args: string[]) {
  const request = parseFactbookSyncArgs(args);
  return "problem" in request ? request.problem : request.options;
}

test("reads the source, the dry run and the source's own flags", () => {
  assert.deepEqual(options("wdi", "--dry-run", "--code=NY.GDP.MKTP.CD"), {
    dryRun: true,
    wbCode: "NY.GDP.MKTP.CD",
  });
  assert.deepEqual(options("wikidata", "--limit=5", "--jurisdiction=uruguay"), {
    dryRun: false,
    limitJurisdictions: 5,
    jurisdictionSlug: "uruguay",
  });
});

test("refuses a mistyped flag instead of starting a run that writes", () => {
  assert.equal(options("wdi", "--dryrun"), 'wdi does not accept "--dryrun".');
  assert.equal(options("vdem-row", "--fact=hdi"), 'vdem-row does not accept "--fact=hdi".');
  assert.equal(options("un-data", "--vid=49x"), '--vid needs a whole number, not "49x".');
  assert.equal(options("world-bank"), 'Unknown source "world-bank".');
});

test("every listed source loads its sync", async () => {
  assert.equal(FACTBOOK_SYNC_SOURCES.length, 21);
  for (const source of FACTBOOK_SYNC_SOURCES) {
    assert.equal(typeof (await source.load()), "function", source.id);
  }
});
