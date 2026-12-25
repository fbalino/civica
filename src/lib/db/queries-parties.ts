import { eq } from "drizzle-orm";
import {
  recordedCoalitionStatus,
  seatShareBase,
  type RecordedCoalitionStatus,
} from "@/lib/legislatures/composition";
import { db } from "./index";
import { wonName } from "@/components/charts/power/chamber";
import { getAllChamberCompositions } from "./queries-chamber-composition";
import { readerNameColumn } from "./reader-name";
import {
  governmentBodies,
  jurisdictions,
  partyPositions,
  sources,
} from "./schema";

// ---------------------------------------------------------------------------
// Party browser: read layer for the cross-country political-party browser +
// ideology compass (/parties). Contract:
// plan/party-ideology-sourcing-resolution-v1.md.
//
// Lists every party row of every chamber whose composition may be shown
// (`chamber-composition/v1`), with its country, chamber and, when a V-Party v2
// match exists, its position. Provenance is load-bearing (§5): a party with no
// recorded position keeps its seats and country but returns `position: null`,
// which the UI renders as "ideology not recorded", never a fabricated dot.
// Chambers whose composition is withheld are returned separately with the
// reason, so the page can say what is left out.
//
// Aggregate/procedural buckets ("Others", "Independents", …) are NOT filtered
// here: they are real seat-holding rows and simply never carry a `position`.
//
// A failed read throws, so the page can tell an outage from an empty catalog.
// ---------------------------------------------------------------------------

/** A V-Party v2 compass position attached to a party (source id `vparty`). */
export interface PartyPosition {
  /**
   * Economic left–right (`v2pariglef` interval point estimate). Roughly
   * −4 (far-left) … +4 (far-right); this is the compass X axis.
   */
  economicLR: number;
  /**
   * `v2pariglef_ord` 0–6 ordinal bucket (0 Far-left … 6 Far-right), for
   * labelling. Null when V-Party did not publish the ordinal.
   */
  economicLROrd: number | null;
  /**
   * Anti-Pluralism Index (`v2xpa_antiplural`), 0 (pluralist) … 1
   * (anti-pluralist); the compass Y axis.
   */
  antiPlural: number;
  /** Populism Index (`v2xpa_popul`), 0–1. Optional third lens. */
  populism: number | null;
  /** The V-Party election year the stored position is coded for. */
  codedYear: number;
  /** How the Civica row was matched: 'exact' | 'abbrev' | 'token'. */
  matchMethod: string;
  source: {
    id: string;
    retrievedAt: string;
    license: string;
    url: string;
  };
}

/**
 * A recorded position is only surfaced as DISPLAYABLE when its match is
 * high-confidence (resolution §4.2). 'review' rows — the fuzzy token matches
 * awaiting curation AND every party seated in a one-party / non-competitive
 * legislature — are kept in the table but never returned as a `position`: the
 * UI renders "ideology not recorded" instead. A wrong ideology is worse than an
 * honest gap, so the gate lives in the read layer and the raw rows stay put for
 * a future curation pass.
 */
const DISPLAYABLE_CONFIDENCE = "high";

/**
 * Raw fields needed to resolve a party's DISPLAYABLE V-Party position — the
 * shape of one joined `getPartiesForBrowser` row, narrowed to just the
 * position columns. Exported + pure (no DB access) so the honesty contract —
 * "only a high-confidence V-Party match may ever render as a fact" — is
 * unit-testable with fixtures, not just exercised implicitly by the live
 * query. See `src/lib/db/__tests__/atl-011-party-honesty.test.ts`.
 */
export interface RawPositionRow {
  matchConfidence: string | null;
  economicLR: number | string | null;
  economicLROrd: number | string | null;
  antiPlural: number | string | null;
  populism: number | string | null;
  codedYear: number | string | null;
  matchMethod: string | null;
  positionSourceId: string | null;
  positionSourceRetrievedAt: string | Date | null;
  positionSourceLicense: string | null;
  positionSourceUrl: string | null;
}

/**
 * Resolves a joined row to a DISPLAYABLE `PartyPosition`, or `null`.
 *
 * This is the single choke point that keeps ideology honest (resolution §5,
 * §4.2): a 'review'-confidence match (fuzzy token match, or ANY party in a
 * one-party / non-competitive legislature per
 * `scripts/ingest-vparty-positions.ts`) — even one that carries fully-formed
 * numeric axis values — is NEVER surfaced as a displayable position. Civica
 * never infers or guesses an ideology; a party without a trusted V-Party
 * match renders "ideology not recorded" instead.
 */
export function resolvePartyPosition(row: RawPositionRow): PartyPosition | null {
  if (
    row.matchConfidence !== DISPLAYABLE_CONFIDENCE ||
    row.economicLR == null ||
    row.antiPlural == null ||
    row.codedYear == null ||
    row.positionSourceId == null ||
    row.positionSourceRetrievedAt == null ||
    row.positionSourceLicense == null ||
    row.positionSourceUrl == null
  ) {
    return null;
  }
  return {
    economicLR: Number(row.economicLR),
    economicLROrd: row.economicLROrd != null ? Number(row.economicLROrd) : null,
    antiPlural: Number(row.antiPlural),
    populism: row.populism != null ? Number(row.populism) : null,
    codedYear: Number(row.codedYear),
    matchMethod: row.matchMethod ?? "exact",
    source: {
      id: row.positionSourceId,
      retrievedAt: new Date(row.positionSourceRetrievedAt).toISOString(),
      license: row.positionSourceLicense,
      url: row.positionSourceUrl,
    },
  };
}

/**
 * Raw fields needed to resolve a party's real seats/coalition source. Exported
 * + pure for the same reason as `resolvePartyPosition`.
 */
export interface RawSeatsSourceRow {
  seatsSourceId: string | null;
  seatsSourceRetrievedAt: string | Date | null;
  seatsSourceLicense: string | null;
  seatsSourceUrl: string | null;
}

/**
 * Resolves a joined row to the chamber's real `SeatsSource`, or `null` when
 * no complete immutable composition-run provenance exists for that chamber.
 * Never defaults to
 * `ipu_parline` (or any other fixed id) — a chamber with no recorded source
 * (legacy pre-provenance seed data) must render an honest "source not
 * recorded" state instead of a fabricated attribution.
 */
export function resolveSeatsSource(row: RawSeatsSourceRow): SeatsSource | null {
  if (
    row.seatsSourceId == null ||
    row.seatsSourceRetrievedAt == null ||
    row.seatsSourceLicense == null ||
    row.seatsSourceUrl == null
  ) {
    return null;
  }
  return {
    id: row.seatsSourceId,
    retrievedAt: new Date(row.seatsSourceRetrievedAt).toISOString(),
    license: row.seatsSourceLicense,
    url: row.seatsSourceUrl,
  };
}

/** The country a party sits in, denormalised for the browser list + filters. */
export interface PartyCountry {
  name: string;
  iso2: string | null;
  slug: string;
  /** World region (the jurisdiction's `continent`, e.g. "Europe"). */
  region: string | null;
}

/**
 * The provenance of a party's seat/coalition data, read from the immutable
 * `party_composition_runs` record linked to that chamber participation.
 *
 * Civica's two composition writers (`scripts/sync-ipu-parline.ts` → source
 * `ipu_parline`, CC-BY-NC-SA-4.0; `scripts/sync-wikidata-parties.ts` → source
 * `wikidata`, CC0) each populate different chambers, so a fixed source id can
 * NOT be assumed for every row — measured live, ~44% of party rows are
 * actually Wikidata-sourced, and a small legacy set (pre-provenance manual
 * seed chambers such as the UK House of Lords or China's National People's
 * Congress) was adopted from legacy data without a complete source tuple.
 * `null` here means exactly that: no complete source, vintage, license, and
 * URL tuple is recorded, so the browser does not invent one.
 */
export interface SeatsSource {
  /** `sources.id` of whichever composition sync last wrote this chamber. */
  id: string;
  /** ISO timestamp of the immutable source retrieval. */
  retrievedAt: string;
  license: string;
  url: string;
}

/** One legislature party, enriched for the browser + compass. */
export interface BrowserParty {
  /** Stable chamber-participation UUID retained across composition refreshes. */
  id: string;
  /** Stable cross-chamber party identity. */
  partyId: string;
  partyName: string;
  /** Party brand colour hex from the source data, if recorded. Null → neutral. */
  color: string | null;
  seatCount: number;
  /**
   * This party's share of its own chamber's seats, 0–1, measured against the
   * chamber's recorded size (see `seatShareBase`), as on the country page.
   */
  seatShare: number | null;
  /** Unknown unless a governing role is recorded; never "opposition". */
  coalitionStatus: RecordedCoalitionStatus;
  country: PartyCountry;
  chamberId: string;
  /** Chamber name, e.g. "German Bundestag". */
  chamber: string;
  /** "upper" | "lower" (the chamber's `chamber_type`), if recorded. */
  chamberType: string | null;
  /** V-Party position, or null when no ideology is recorded for this party. */
  position: PartyPosition | null;
  /**
   * The real source of this party's seat/coalition data, or null when the
   * chamber's retained row has no complete composition-run provenance (legacy
   * seed data; see `SeatsSource`). Never assume `ipu_parline`.
   */
  seatsSource: SeatsSource | null;
}

/** A chamber whose stored party rows are not shown, with the reason. */
export interface WithheldChamber {
  id: string;
  country: PartyCountry;
  chamber: string;
  reason: string;
  /** Source of the rows left out, or null when none is recorded. */
  sourceId: string | null;
}

/** Coverage + filter-facet aggregates for the browser header, caption, and filters. */
export interface PartyBrowserFacets {
  /** Distinct countries that have at least one listed party. */
  countries: PartyCountry[];
  /** Distinct regions (jurisdiction continents) present, sorted. */
  regions: string[];
  /** Chambers with at least one listed party. */
  chambers: number;
  /** Listed rows: one per party and chamber. */
  totalParties: number;
  /** Listed rows carrying a V-Party position (plotted on the compass). */
  partiesWithPosition: number;
  /**
   * Different parties among the plotted rows. A party seated in both chambers
   * has two rows but counts once here.
   */
  distinctPartiesWithPosition: number;
  /** Total seats across all listed rows. */
  totalSeats: number;
  /** Seats held by parties that carry a V-Party position. */
  seatsWithPosition: number;
  /** Chambers with at least one party recorded as governing. */
  chambersWithGovernment: number;
}

export interface PartyBrowserData {
  parties: BrowserParty[];
  withheldChambers: WithheldChamber[];
  facets: PartyBrowserFacets;
}

/**
 * Every aggregate the page prints, computed from the rows it lists, so a
 * withheld chamber can never leak into a total.
 */
export function partyBrowserFacets(
  parties: readonly BrowserParty[],
): PartyBrowserFacets {
  const countries = new Map(parties.map((p) => [p.country.slug, p.country]));
  const chamberKey = (p: BrowserParty) => `${p.country.slug}|${p.chamberId}`;
  const positioned = parties.filter((p) => p.position);
  const seats = (rows: readonly BrowserParty[]) =>
    rows.reduce((sum, p) => sum + p.seatCount, 0);
  return {
    countries: [...countries.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "en"),
    ),
    regions: [
      ...new Set([...countries.values()].flatMap((c) => c.region ?? [])),
    ].sort(),
    chambers: new Set(parties.map(chamberKey)).size,
    totalParties: parties.length,
    partiesWithPosition: positioned.length,
    distinctPartiesWithPosition: new Set(
      positioned.map((p) => `${p.country.slug}|${p.partyName.toLowerCase()}`),
    ).size,
    totalSeats: seats(parties),
    seatsWithPosition: seats(positioned),
    chambersWithGovernment: new Set(
      parties
        .filter((p) => p.coalitionStatus === "in_government")
        .map(chamberKey),
    ).size,
  };
}

/**
 * Every listed party with country, chamber and optional V-Party position,
 * ordered by country then descending seats, plus the withheld chambers.
 */
export async function getPartiesForBrowser(): Promise<PartyBrowserData> {
  const [compositions, bodies, positionRows] = await Promise.all([
    getAllChamberCompositions(),
    db
      .select({
        id: governmentBodies.id,
        chamber: governmentBodies.name,
        chamberType: governmentBodies.chamberType,
        countryName: readerNameColumn,
        iso2: jurisdictions.iso2,
        slug: jurisdictions.slug,
        region: jurisdictions.continent,
      })
      .from(governmentBodies)
      .innerJoin(
        jurisdictions,
        eq(governmentBodies.jurisdictionId, jurisdictions.id),
      )
      .where(eq(governmentBodies.branch, "legislative"))
      .orderBy(readerNameColumn, governmentBodies.hierarchyLevel),
    // Only high-confidence matches are DISPLAYABLE (§4.2); the resolver
    // below re-checks every row.
    db
      .select({
        legislaturePartyId: partyPositions.legislaturePartyId,
        economicLR: partyPositions.economicLeftRight,
        economicLROrd: partyPositions.economicLrOrd,
        antiPlural: partyPositions.antiPluralism,
        populism: partyPositions.populism,
        codedYear: partyPositions.codedYear,
        matchMethod: partyPositions.matchMethod,
        matchConfidence: partyPositions.matchConfidence,
        positionSourceId: sources.id,
        positionSourceRetrievedAt: sources.lastSyncAt,
        positionSourceLicense: sources.license,
        positionSourceUrl: sources.baseUrl,
      })
      .from(partyPositions)
      .leftJoin(sources, eq(sources.id, partyPositions.sourceId))
      .where(eq(partyPositions.matchConfidence, DISPLAYABLE_CONFIDENCE)),
  ]);
  const positions = new Map(
    positionRows.map((row) => [
      row.legislaturePartyId,
      resolvePartyPosition(row),
    ]),
  );

  const parties: BrowserParty[] = [];
  const withheldChambers: WithheldChamber[] = [];
  for (const body of bodies) {
    const composition = compositions.get(body.id);
    if (!composition) continue;
    const country: PartyCountry = {
      name: body.countryName,
      iso2: body.iso2,
      slug: body.slug,
      region: body.region,
    };
    // A whole chamber as its last vote left it stands with its date, never as seats held.
    // The result of a part of a chamber is no composition: it stays out, with the reason.
    const last = composition.status === "withheld" && composition.last?.covers !== "part" ? composition.last : null;
    if (composition.status === "withheld" && !last) {
      withheldChambers.push({
        id: body.id,
        country,
        chamber: body.chamber,
        reason: composition.reason,
        sourceId: composition.sourceRow?.sourceId ?? null,
      });
      continue;
    }
    if (composition.status !== "reported" && !last) continue;
    const shareBase = seatShareBase(composition.totalSeats, last?.seats ?? (composition.status === "reported" ? composition.reportedSeats : 0));
    for (const row of last ? last.parties : composition.parties) {
      parties.push({
        id: row.id,
        partyId: row.partyId,
        partyName: row.partyName,
        color: row.partyColor,
        seatCount: row.seatCount,
        seatShare: shareBase > 0 ? row.seatCount / shareBase : null,
        coalitionStatus: recordedCoalitionStatus(row.isRulingCoalition),
        country,
        chamberId: body.id,
        chamber: last ? wonName(body.chamber, last) : body.chamber,
        chamberType: body.chamberType,
        position: positions.get(row.id) ?? null,
        // Never fabricate seat provenance: a chamber with no complete source
        // run resolves to null, rendered as "source not recorded".
        seatsSource: resolveSeatsSource({
          seatsSourceId: row.sourceId,
          seatsSourceRetrievedAt: row.sourceRetrievedAt,
          seatsSourceLicense: row.sourceLicense,
          seatsSourceUrl: row.sourceUrl,
        }),
      });
    }
  }
  return { parties, withheldChambers, facets: partyBrowserFacets(parties) };
}
