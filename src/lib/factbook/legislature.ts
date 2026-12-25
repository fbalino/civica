import { resolvePartyColor } from "@/lib/data/party-colors";
import { getCountryElections } from "@/lib/db/queries-elections";
import { getLegislatureRecords } from "@/lib/db/queries-government";
import {
  latestLegislativeElection,
  nextLegislativeElection,
} from "@/lib/elections/calendar";

export interface LegislatureParty {
  id: string;
  name: string;
  seats: number;
  color: string;
}

export interface LegislatureChamber {
  /** Stable id used for keying / routing */
  id: string;
  /** "Lower" | "Upper" — the slot the body occupies. Unicameral always "Lower". */
  slot: "lower" | "upper";
  name: string;
  total: number;
  /** Friendly subtitle like "360 seats" — hover-hint will pull from this */
  sub: string;
  parties: LegislatureParty[];
  /** Sum of party-attributed seats currently shown in the hemicycle. */
  accountedSeats?: number;
  /** True when fewer than 80% of chamber seats are attributed to parties. */
  isPartialComposition?: boolean;
}

export interface LegislatureData {
  /** Always present when data exists. Unicameral chambers go here. */
  lower: LegislatureChamber;
  /** Bicameral upper chamber, or null. */
  upper: LegislatureChamber | null;
  /** Curated coalition label, when known. */
  coalition: string | null;
  /** ISO year of the next scheduled election, when known. */
  nextElection: string | null;
  nextElectionBasis: "source_dated" | "term_projection" | null;
  nextElectionStatus: "tentative" | "source_dated" | "unknown" | null;
}

/**
 * Loads chamber composition for ONE jurisdiction.
 *
 * Returns `null` if the country has no legislative bodies (e.g. Vatican,
 * absolute monarchies with no legislature ingested) — the parent should
 * hide the section entirely in that case.
 */
export async function getLegislatureForJurisdiction(
  jurisdictionId: string,
): Promise<LegislatureData | null> {
  const { bodies, parties: allParties } =
    await getLegislatureRecords(jurisdictionId);
  if (bodies.length === 0) return null;

  const lowerBody = bodies.find((b) => b.chamberType === "lower") ?? bodies[0];
  const upperBody = bodies.find((b) => b.chamberType === "upper") ?? null;

  function buildChamber(
    body: typeof lowerBody,
    slot: "lower" | "upper",
  ): LegislatureChamber {
    const bp = allParties.filter((p) => p.bodyId === body.id);
    const totalSeats =
      body.totalSeats || bp.reduce((sum, p) => sum + p.seatCount, 0);
    const sumPartySeats = bp.reduce((sum, p) => sum + p.seatCount, 0);

    // Data-quality guard: if the sum of party
    // seats is 20%+ over the chamber total (multi-election aggregation
    // bug in some IPU/Wikidata syncs), normalise into the chamber total.
    const isAggregated = sumPartySeats > 0 && sumPartySeats > totalSeats * 1.2;

    const seen = new Set<string>();
    let parties: LegislatureParty[] = bp.map((p, i) => {
      let slug = p.partyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      if (!slug || seen.has(slug)) slug = `${slug || "party"}-${i}`;
      seen.add(slug);
      const normalisedSeats = isAggregated
        ? Math.round((p.seatCount / sumPartySeats) * totalSeats)
        : p.seatCount;
      return {
        id: slug,
        name: p.partyName,
        seats: normalisedSeats,
        color: resolvePartyColor(p.partyColor, p.partyName, i),
      };
    });

    if (isAggregated) parties = parties.filter((p) => p.seats > 0);

    const accountedSeats = parties.reduce((sum, p) => sum + p.seats, 0);
    const isPartialComposition =
      totalSeats > 0 && accountedSeats > 0 && accountedSeats < totalSeats * 0.8;

    return {
      id: body.id,
      slot,
      name: body.name,
      total: totalSeats,
      sub: `${totalSeats} seats`,
      parties,
      accountedSeats,
      isPartialComposition,
    };
  }

  const lower = buildChamber(lowerBody, "lower");
  const upper = upperBody ? buildChamber(upperBody, "upper") : null;

  // Empty-state guard: if there are no parties AND no totalSeats, the
  // composition section would be a hollow shell. Treat as "no data".
  if (
    lower.total === 0 &&
    lower.parties.length === 0 &&
    (!upper || (upper.total === 0 && upper.parties.length === 0))
  ) {
    return null;
  }

  const elections = await getCountryElections(jurisdictionId);
  const latestPast = latestLegislativeElection(elections, bodies);
  const futureElection = nextLegislativeElection(elections);
  const futureAudit = futureElection?.audit ?? null;

  let nextElection: string | null = null;
  if (futureElection?.election.electionDate) {
    const year = new Date(futureElection.election.electionDate).getUTCFullYear();
    nextElection =
      futureAudit?.temporalClass === "projection_due"
        ? `Est. due ${year}`
        : `Source-dated ${year}`;
  } else if (latestPast?.election.electionDate) {
    // No upcoming election scheduled, show the year of the most recent.
    nextElection = `Last: ${new Date(latestPast.election.electionDate).getUTCFullYear()}`;
  }

  return {
    lower,
    upper,
    coalition: null, // Coalition copy is not currently in the schema.
    nextElection,
    nextElectionBasis:
      futureAudit?.temporalClass === "projection_due"
        ? "term_projection"
        : futureAudit?.temporalClass === "source_dated_upcoming"
          ? "source_dated"
          : null,
    nextElectionStatus:
      futureAudit?.temporalClass === "projection_due"
        ? "unknown"
        : futureAudit?.sourceEventStatus === "tentative"
          ? "tentative"
          : futureAudit?.sourceEventStatus === "source_dated"
            ? "source_dated"
            : futureAudit
              ? "unknown"
              : null,
  };
}
