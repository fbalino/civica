import assert from "node:assert/strict";
import test from "node:test";

import type { QualifiedElection } from "@/lib/db/queries-elections";

import {
  buildElectionsPageModel,
  countriesWithCompiledResults,
  electionCoverageByCountry,
} from "./page-model";
import { howPresidentIsChosen } from "@/lib/country/factbook-elections";
import { auditedRow, countryRows, outlookOf, PLACES, SLUGS } from "./__fixtures__/audited-places";
import { ELECTION_CORPUS_AUDIT } from "./corpus-audit-runtime";

type Rows = Parameters<typeof buildElectionsPageModel>[0];

const pastOf = (rows: Rows) => buildElectionsPageModel(rows, { outlooks: [], today: TODAY });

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
  const { slug } = projection.jurisdiction;
  const rows = [auditedRow(related.rowId), auditedRow(primary.rowId), auditedRow(projection.rowId)] as unknown as Rows;
  const model = buildElectionsPageModel(rows, { outlooks: [outlookOf(slug, TODAY, { withFactbook: false, rows: [auditedRow(projection.rowId)] as unknown as QualifiedElection[] })], today: TODAY });
  assert.deepEqual(
    model.past.map((event) => event.id),
    [primary.rowId],
  );
  assert.deepEqual(
    model.past[0].contests?.map((contest) => contest.id).sort(),
    [primary.rowId, related.rowId].sort(),
  );
  assert.deepEqual(
    model.upcoming.map(({ country, projected }) => [model.countries[country].slug, projected]),
    [[slug, true]],
  );
});

test("repeated countries and sources are stored once and unrendered fields are dropped", () => {
  const model = pastOf([auditedRow(primary.rowId), auditedRow(related.rowId)] as unknown as Rows);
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

test("countriesWithCompiledResults lists exactly the slugs with compiled results", () => {
  const coverage = electionCoverageByCountry(TODAY);
  const expected = Object.entries(coverage)
    .filter(([, entry]) => entry.compiledResults > 0)
    .map(([slug]) => slug)
    .sort();
  assert.deepEqual(countriesWithCompiledResults(), expected);
});

test("a date on which every member was appointed is marked by the rule of the country page, and what the Factbook leaves open has its sentence", () => {
  const read = (slug: string) => buildElectionsPageModel(countryRows(slug), { outlooks: [outlookOf(slug, "2026-12-25")], today: "2026-12-25" });
  const council = read("saudi-arabia").past;
  assert.ok(council.length > 0 && council.every(({ appointed, contests }) => appointed && contests?.every((contest) => contest.appointed)));
  assert.ok(read("uruguay").past.every(({ appointed }) => appointed === undefined));
  assert.match(read("ukraine").unsettled[0].text, /martial law/);
  assert.deepEqual(read("uruguay").unsettled, []);
});

test("a president a parliament or a college chose is marked in every country, and one the voters chose is not", () => {
  const presidents = (slug: string) => buildElectionsPageModel(countryRows(slug), { outlooks: [outlookOf(slug, "2026-12-25")], today: "2026-12-25" }).past.filter(({ type }) => type === "presidential");
  for (const slug of SLUGS) {
    // Samoa's chief of state is chosen by its parliament too, and is no president. A vote with a turnout was the voters', whatever the rule is today.
    if (howPresidentIsChosen(PLACES[slug].government) === "indirect") assert.ok(presidents(slug).every(({ indirect, turnout }) => indirect || turnout), slug);
  }
  assert.ok(["south-africa", "malta", "nepal", "greece", "switzerland", "latvia", "vietnam"].every((slug) => presidents(slug).length > 0 && presidents(slug).every(({ indirect }) => indirect)));
  assert.ok(["united-states", "uruguay"].every((slug) => presidents(slug).every(({ indirect }) => indirect === undefined)));
});

test("a future date moves to the passed list once it is behind the render date", () => {
  const sourceDated = ELECTION_CORPUS_AUDIT.rows.find(
    (candidate) =>
      candidate.temporalClass === "source_dated_upcoming" &&
      candidate.disposition === "qualified_event",
  )!;
  const states = (today: string) => {
    const outlook = (rowId: string, slug: string) => outlookOf(slug, today, { withFactbook: false, rows: [auditedRow(rowId)] as unknown as QualifiedElection[] });
    const outlooks = [outlook(sourceDated.rowId, sourceDated.jurisdiction.slug), outlook(projection.rowId, projection.jurisdiction.slug)];
    const { upcoming, datePassed, termOver, countries } = buildElectionsPageModel([], { outlooks, today });
    return Object.fromEntries(Object.entries({ upcoming, datePassed, termOver }).map(([key, rows]) => [key, rows.map(({ country }) => countries[country].slug).sort()]));
  };
  const [dated, counted] = [sourceDated.jurisdiction.slug, projection.jurisdiction.slug];
  assert.deepEqual(states(TODAY), { upcoming: [dated, counted].sort(), datePassed: [], termOver: [] });
  // An estimate is never listed as an election that took place.
  assert.deepEqual(states("2100-01-01"), { upcoming: [], datePassed: [dated], termOver: [counted] });

  const { slug } = sourceDated.jurisdiction;
  assert.ok(electionCoverageByCountry(TODAY)[slug].sourceDatedFuture > 0);
  const later = electionCoverageByCountry("2100-01-01")[slug];
  assert.equal(later.sourceDatedFuture, 0);
  assert.ok(later.datePassed > 0);
  assert.equal(later.hasProjection, false);
});

const legislative = (slug: string) => pastOf(countryRows(slug)).past.filter(({ type }) => type === "legislative");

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

test("a chamber stored as mixed is not said to be elected from party lists", () => {
  const rows = countryRows("spain").map((each) => ({ ...each, election: { ...each.election, electoralSystem: "List PR" } })) as unknown as Rows;
  const systems = new Map(rows.flatMap(({ election }) => (election.bodyId ? [[election.bodyId, { family: "mixed_system", subsystem: "list_proportional_representation_list_pr" }] as const] : [])));
  const labels = (stored: typeof systems) => new Set(buildElectionsPageModel(rows, { outlooks: [], today: TODAY, systems: stored }).past.flatMap(({ contests = [] }) => contests.flatMap(({ system }) => system?.label ?? [])));
  assert.deepEqual([[...labels(systems)], [...labels(new Map())]], [["Mixed system"], ["List PR"]]);
});

test("two chambers elected on one day keep their own system, the lower one first", () => {
  const rows = countryRows("spain").map((each) => ({ ...each, election: { ...each.election, electoralSystem: `System of ${each.election.id}`, electionName: `2023 ${each.audit.jurisdictionIdentity?.sourceRecordId} election` } })) as unknown as Rows;
  const [vote] = pastOf(rows).past.filter(({ type }) => type === "legislative");
  assert.equal(vote.contests?.length, 2);
  assert.match(vote.contests![0].chamber!, /-LC\d+/);
  for (const { id, system } of vote.contests!) assert.equal(system?.label, `System of ${id}`);
});

test("Kazakhstan: a vote is not listed under a rule the Factbook contradicts for that very vote", () => {
  const read = (label: string) => {
    const rows = countryRows("kazakhstan").map((row) => ({ ...row, election: { ...row.election, electoralSystem: label } })) as QualifiedElection[];
    return buildElectionsPageModel(rows, { outlooks: [outlookOf("kazakhstan", "2026-12-25", { rows })], today: "2026-12-25" }).past.find(({ date }) => date === "2023-03-19")?.contests?.[0].system?.label;
  };
  // The Factbook gives a mixed system for the vote of that day.
  assert.deepEqual([read("List PR"), read("Parallel (MMM)")], [undefined, "Parallel (MMM)"]);
  // Nor is an appointed council listed under any rule for voters.
  const { past } = buildElectionsPageModel(countryRows("mali"), { outlooks: [outlookOf("mali", "2026-12-25")], today: "2026-12-25" });
  assert.deepEqual(past.filter(({ appointed }) => appointed).flatMap(({ contests = [] }) => contests.map(({ system }) => system)), [undefined]);
});
