import assert from "node:assert/strict";
import test from "node:test";

import {
  buildElectionsPageModel,
  electionCoverageByCountry,
} from "./page-model";
import { ELECTION_CORPUS_AUDIT, getElectionAuditRow } from "./corpus-audit-runtime";

type Rows = Parameters<typeof buildElectionsPageModel>[0];

function row(rowId: string, extra: Record<string, unknown> = {}) {
  const audit = getElectionAuditRow(rowId)!;
  return {
    election: {
      id: rowId,
      electionDate: audit.electionDate,
      electionType: audit.normalizedType,
      electionName: "Election",
      electoralSystem: "Proportional",
      turnoutPercent: 61.5,
    },
    jurisdiction: {
      slug: audit.jurisdiction.slug,
      name: audit.jurisdiction.slug,
      iso2: "XX",
      iso3: "XXX",
      continent: "Asia",
      statusNote: "a long status note",
    },
    results: [],
    audit,
    eventSourceUrl: "https://example.test/event",
    ...extra,
  };
}

const primary = ELECTION_CORPUS_AUDIT.rows.find(
  (candidate) =>
    candidate.disposition === "qualified_event" &&
    candidate.temporalClass === "historical" &&
    candidate.relatedContestRowIds.length > 0,
)!;
const related = ELECTION_CORPUS_AUDIT.rows.find(
  (candidate) =>
    candidate.primaryRowId === primary.rowId &&
    candidate.rowId !== primary.rowId &&
    candidate.temporalClass === "historical",
)!;
const projection = ELECTION_CORPUS_AUDIT.rows.find(
  (candidate) =>
    candidate.disposition === "projection_only" &&
    candidate.primaryRowId === candidate.rowId,
)!;

test("a chamber contest is listed under its event, never as a second event", () => {
  const model = buildElectionsPageModel([
    row(related.rowId),
    row(primary.rowId),
    row(projection.rowId),
  ] as unknown as Rows);
  assert.deepEqual(
    model.past.map((event) => event.id),
    [primary.rowId],
  );
  assert.deepEqual(
    model.past[0].related.map((contest) => contest.id),
    [related.rowId],
  );
  assert.deepEqual(
    model.upcoming.map(({ id, projected }) => ({ id, projected })),
    [{ id: projection.rowId, projected: true }],
  );
});

test("repeated countries and sources are stored once and unrendered fields are dropped", () => {
  const model = buildElectionsPageModel([
    row(primary.rowId),
    row(related.rowId),
  ] as unknown as Rows);
  assert.equal(model.countries.length, 1);
  const [event] = model.past;
  assert.equal(
    model.countries[event.country].slug,
    primary.jurisdiction.slug,
  );
  assert.equal(
    model.sources[event.source!].source,
    primary.evidence.sourceId,
  );
  assert.doesNotMatch(JSON.stringify(model), /status note|iso3|XXX/);
});

test("country coverage counts only rows the audit made public", () => {
  const coverage = electionCoverageByCountry();
  const japan = ELECTION_CORPUS_AUDIT.rows.filter(
    (candidate) => candidate.jurisdiction.slug === "japan",
  );
  assert.ok(japan.some((candidate) => candidate.disposition === "quarantined"));
  assert.equal(
    coverage.japan.historicalRecords,
    japan.filter(
      (candidate) =>
        candidate.disposition.startsWith("qualified") &&
        candidate.temporalClass === "historical",
    ).length,
  );
  assert.equal(coverage["no-such-country"], undefined);
});
