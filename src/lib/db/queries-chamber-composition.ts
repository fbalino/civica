import { cache } from "react";
import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { db } from "./index";
import { getLegislativeBodies } from "./queries-government-bodies";
import {
  governmentBodies,
  jurisdictions,
  legislatureParties,
  partyCompositionRuns,
} from "./schema";
import {
  resolveChamberCompositions,
  type ChamberComposition,
} from "@/lib/legislatures/composition";

/** One current chamber-party row with the source that reported it. */
export interface ChamberPartyRow {
  id: string;
  bodyId: string;
  partyId: string;
  partyName: string;
  partyColor: string | null;
  seatCount: number;
  isRulingCoalition: boolean | null;
  wikidataQid: string | null;
  /** ISO alpha-2 code of the chamber's country. */
  countryIso2: string | null;
  sourceId: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceRetrievedAt: Date | null;
}

export type LoadedChamberComposition = ChamberComposition<ChamberPartyRow>;

const isLegislative = eq(governmentBodies.branch, "legislative");

/** Current party rows, largest first, with the source of their composition. */
function readPartyRows(scope?: SQL): Promise<ChamberPartyRow[]> {
  return db
    .select({
      id: legislatureParties.id,
      bodyId: legislatureParties.bodyId,
      partyId: legislatureParties.partyId,
      partyName: legislatureParties.partyName,
      partyColor: legislatureParties.partyColor,
      seatCount: legislatureParties.seatCount,
      isRulingCoalition: legislatureParties.isRulingCoalition,
      wikidataQid: legislatureParties.wikidataQid,
      countryIso2: jurisdictions.iso2,
      sourceId: partyCompositionRuns.sourceId,
      sourceUrl: partyCompositionRuns.sourceUrl,
      sourceLicense: partyCompositionRuns.sourceLicense,
      sourceRetrievedAt: partyCompositionRuns.sourceRetrievedAt,
    })
    .from(legislatureParties)
    .innerJoin(
      governmentBodies,
      eq(legislatureParties.bodyId, governmentBodies.id),
    )
    .innerJoin(
      jurisdictions,
      eq(governmentBodies.jurisdictionId, jurisdictions.id),
    )
    .leftJoin(
      partyCompositionRuns,
      eq(partyCompositionRuns.id, legislatureParties.compositionRunId),
    )
    .where(and(isLegislative, eq(legislatureParties.isCurrent, true), scope))
    .orderBy(
      desc(legislatureParties.seatCount),
      asc(legislatureParties.partyName),
      asc(legislatureParties.id),
    );
}

/**
 * Current composition of every legislative chamber in one country, keyed by
 * body id, under the shared `chamber-composition/v1` rule. This is the only
 * read path for party seats on a country page, /compare, and the public APIs.
 * Read once per page render.
 */
export const getChamberCompositions = cache(
  async (
    jurisdictionId: string,
  ): Promise<Map<string, LoadedChamberComposition>> => {
    const [bodies, rows] = await Promise.all([
      getLegislativeBodies(jurisdictionId),
      readPartyRows(eq(governmentBodies.jurisdictionId, jurisdictionId)),
    ]);
    return resolveChamberCompositions(bodies, rows);
  },
);

/** The same compositions for every country, for the party browser. */
export async function getAllChamberCompositions(): Promise<
  Map<string, LoadedChamberComposition>
> {
  const [bodies, rows] = await Promise.all([
    db
      .select({
        id: governmentBodies.id,
        jurisdictionId: governmentBodies.jurisdictionId,
        totalSeats: governmentBodies.totalSeats,
      })
      .from(governmentBodies)
      .where(isLegislative),
    readPartyRows(),
  ]);
  return resolveChamberCompositions(bodies, rows);
}
