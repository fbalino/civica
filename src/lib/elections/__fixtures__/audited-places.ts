import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

import { electionOutlook } from "@/lib/country/elections";
import { chambersOf } from "@/lib/country/factbook-government";
import type { ElectionOutlook } from "@/lib/db/queries-election-outlook";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { contradictedVotes } from "../contradicted";
import { ELECTION_CORPUS_AUDIT, getElectionAuditRow } from "../corpus-audit-runtime";

/** The day the Factbook's edition was archived. */
export const EDITION = "2026-01-23";

/** The Government section of every place, as the country tests keep it (public domain and CC0). */
export const PLACES: Record<string, { type: string; government: Record<string, unknown> | null }> = JSON.parse(
  gunzipSync(readFileSync(new URL("../../country/__fixtures__/places-2026-12-25.json.gz", import.meta.url))).toString("utf8"),
);
export const SLUGS = Object.keys(PLACES);

/** An audited row as the database would give it, for a country that has only its slug for a name. */
export function auditedRow(rowId: string, extra: Record<string, unknown> = {}) {
  const audit = getElectionAuditRow(rowId)!;
  return {
    election: {
      id: rowId,
      jurisdictionId: audit.jurisdiction.slug,
      bodyId: audit.chamberContestKey?.split("|").at(-1) ?? null,
      electionDate: audit.electionDate,
      electionType: audit.normalizedType,
      electionName: "Election",
      electoralSystem: "Proportional",
      turnoutPercent: 61.5,
    },
    jurisdiction: { slug: audit.jurisdiction.slug, name: audit.jurisdiction.slug, iso2: "XX", iso3: "XXX", continent: "Asia", statusNote: "a long status note" },
    results: [],
    audit,
    eventSourceUrl: "https://example.test/event",
    ...extra,
  };
}

/** Every audited row of a country in date order, with one turnout for all its legislative votes. */
export const countryRows = (slug: string) =>
  ELECTION_CORPUS_AUDIT.rows
    .filter(({ jurisdiction, disposition }) => jurisdiction.slug === slug && disposition !== "quarantined")
    .sort((a, b) => (a.electionDate ?? "").localeCompare(b.electionDate ?? ""))
    .map(({ rowId, fieldEligibility }) => {
      const base = auditedRow(rowId);
      return fieldEligibility.turnout ? base : { ...base, election: { ...base.election, turnoutPercent: null } };
    }) as unknown as QualifiedElection[];

/** The rows `getQualifiedElections` leaves after the votes the Factbook contradicts. */
export function keptRows(slug: string): QualifiedElection[] {
  const rows = countryRows(slug);
  const out = contradictedVotes(rows, PLACES[slug]?.government, EDITION);
  return rows.filter(({ election }) => !out.has(election.id));
}

/** What `getElectionOutlooks` gives for the place, from saved data. `withFactbook` off leaves only the audited rows. */
export function outlookOf(slug: string, today: string, { rows = keptRows(slug), withFactbook = true }: { rows?: readonly QualifiedElection[]; withFactbook?: boolean } = {}): ElectionOutlook {
  const chambers = new Map(
    countryRows(slug).flatMap(({ election, audit }) => {
      const code = /-(LC|UC)\d+/.exec(audit.jurisdictionIdentity?.sourceRecordId ?? "")?.[1];
      return election.bodyId && code ? [[election.bodyId, code === "UC" ? "upper" : "lower"] as const] : [];
    }),
  );
  const type = PLACES[slug]?.type;
  const printed = chambersOf(PLACES[slug]?.government);
  // The audit has no names. In the database the two sources name these bodies alike.
  const nameOf = (chamberType: string) => printed.find(({ slot }) => slot === chamberType || (slot === "only" && chamberType === "lower"))?.name ?? `${chamberType} chamber`;
  return {
    ...electionOutlook({
      place: slug,
      rows,
      bodies: [...chambers].map(([id, chamberType]) => ({ id, name: nameOf(chamberType), chamberType })),
      government: withFactbook ? PLACES[slug]?.government : null,
      isOwnState: type !== "dependency_or_territory" && type !== "aggregate_or_special_area",
      today,
      edition: EDITION,
    }),
    place: { slug, name: slug, iso2: "XX", continent: "Asia", isState: type === "sovereign_state" },
  };
}
