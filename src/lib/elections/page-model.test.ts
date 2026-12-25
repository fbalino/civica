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

/** The day of the audit, so every audited future date is still ahead. */
const TODAY = ELECTION_CORPUS_AUDIT.asOf;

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
  ] as unknown as Rows, TODAY);
  assert.deepEqual(
    model.past.map((event) => event.id),
    [primary.rowId],
  );
  assert.deepEqual(
    model.past[0].contests?.map((contest) => contest.id).sort(),
    [primary.rowId, related.rowId].sort(),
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
  ] as unknown as Rows, TODAY);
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
  const coverage = electionCoverageByCountry(TODAY);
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

test("a future date moves to the passed list once it is behind the render date", () => {
  const sourceDated = ELECTION_CORPUS_AUDIT.rows.find(
    (candidate) =>
      candidate.temporalClass === "source_dated_upcoming" &&
      candidate.disposition === "qualified_event",
  )!;
  const rows = [row(sourceDated.rowId), row(projection.rowId)] as unknown as Rows;
  const ids = (today: string) => {
    const { upcoming, datePassed, termOver } = buildElectionsPageModel(rows, today);
    return {
      upcoming: upcoming.map(({ id }) => id),
      datePassed: datePassed.map(({ id }) => id),
      termOver: termOver.map(({ id }) => id),
    };
  };
  assert.deepEqual(ids(TODAY), {
    upcoming: [sourceDated.rowId, projection.rowId],
    datePassed: [],
    termOver: [],
  });
  // An estimate is never listed as an election that took place.
  assert.deepEqual(ids("2100-01-01"), {
    upcoming: [],
    datePassed: [sourceDated.rowId],
    termOver: [projection.rowId],
  });

  const { slug } = sourceDated.jurisdiction;
  assert.ok(electionCoverageByCountry(TODAY)[slug].sourceDatedFuture > 0);
  const later = electionCoverageByCountry("2100-01-01")[slug];
  assert.equal(later.sourceDatedFuture, 0);
  assert.ok(later.datePassed > 0);
  assert.equal(later.hasProjection, false);
});

/** Every audited row of a country, as the database would give it, with one turnout for all its legislative votes. */
const countryRows = (slug: string) =>
  ELECTION_CORPUS_AUDIT.rows
    .filter(({ jurisdiction, disposition }) => jurisdiction.slug === slug && disposition !== "quarantined")
    .sort((a, b) => (a.electionDate ?? "").localeCompare(b.electionDate ?? ""))
    .map((audited) => {
      const base = row(audited.rowId);
      return audited.fieldEligibility.turnout ? base : { ...base, election: { ...base.election, turnoutPercent: null } };
    }) as unknown as Rows;
const legislative = (slug: string, today = TODAY) => buildElectionsPageModel(countryRows(slug), today).past.filter(({ type }) => type === "legislative");

test("an upper chamber renewed on its own day never carries the voters of the general election", () => {
  // Appointed in The Bahamas, chosen by other bodies in Belgium. In Gabon the
  // two chambers' figures differ, and in Kazakhstan the lower one has none.
  for (const [slug, senate] of [["the-bahamas", "2026-05-20"], ["belgium", "2024-07-18"], ["gabon", "2025-11-08"], ["kazakhstan", "2023-01-14"]]) {
    const vote = legislative(slug).find(({ date }) => date === senate);
    assert.ok(vote, slug);
    assert.equal(vote.turnout, undefined, slug);
    assert.equal(vote.turnoutElsewhere, true, slug);
  }
  assert.equal(legislative("belgium").find(({ date }) => date === "2024-06-09")?.turnout?.percent, 61.5);
  // Elected with the lower house, on one day: the voters are the same ones.
  assert.equal(legislative("uruguay")[0].turnout?.percent, 61.5);
});

test("no country keeps a turnout for an upper chamber that voted alone", () => {
  const upper = ELECTION_CORPUS_AUDIT.rows.filter(({ jurisdictionIdentity, disposition }) => disposition === "qualified_event" && /-UC\d+/.test(jurisdictionIdentity?.sourceRecordId ?? ""));
  const slugs = [...new Set(upper.map(({ jurisdiction }) => jurisdiction.slug))];
  const dropped = slugs.flatMap((slug) => legislative(slug).filter(({ turnoutElsewhere }) => turnoutElsewhere).map(() => slug));
  assert.equal(dropped.length, 14);
});

test("a country's estimate is its lower chamber's, and one whose term has run out is not still to come", () => {
  // Ethiopia elected its lower chamber on June 1, 2026. Only the other chamber's term counts to October.
  const ethiopia = buildElectionsPageModel(countryRows("ethiopia"), "2026-12-25");
  assert.deepEqual(ethiopia.upcoming.map(({ date }) => date), ["2031-06-01"]);
  assert.deepEqual(ethiopia.termOver, []);
  const morocco = (today: string) => {
    const { upcoming, termOver } = buildElectionsPageModel(countryRows("morocco"), today);
    return [upcoming.length, termOver.map(({ date }) => date)];
  };
  assert.deepEqual(morocco("2026-09-08"), [1, []]);
  assert.deepEqual(morocco("2026-09-09"), [0, ["2026-09-08"]]);
  assert.deepEqual(morocco("2027-01-01"), [0, ["2026-09-08"]]);
  // Both chambers due on one day are one estimate, whichever row stands for them.
  assert.equal(buildElectionsPageModel(countryRows("italy"), TODAY).upcoming.filter(({ projected }) => projected).length, 1);
});

test("two chambers elected on one day keep their own system, the lower one first", () => {
  const rows = countryRows("spain").map((each) => ({ ...each, election: { ...each.election, electoralSystem: `System of ${each.election.id}`, electionName: `2023 ${each.audit.jurisdictionIdentity?.sourceRecordId} election` } })) as unknown as Rows;
  const [vote] = buildElectionsPageModel(rows, TODAY).past.filter(({ type }) => type === "legislative");
  assert.equal(vote.contests?.length, 2);
  assert.match(vote.contests![0].chamber!, /-LC\d+/);
  for (const { id, system } of vote.contests!) assert.equal(system?.label, `System of ${id}`);
});
