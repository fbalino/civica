import { cache } from "react";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { CountryElections } from "@/lib/country/elections";
import { db } from "./index";
import { getElectionOutlook, getElectionOutlooks } from "./queries-election-outlook";
import { getCountryElections, getQualifiedElections, type QualifiedElection } from "./queries-elections";
import { getFactbookGovernmentSection } from "./queries-factbook";
import { getFactbookChamberTexts } from "./queries-factbook-government";
import { getLegislativeBodies } from "./queries-government-bodies";
import {
  governmentBodies,
  jurisdictions,
  legislatureParties,
  partyCompositionRuns,
} from "./schema";
import { chamberContexts } from "@/lib/legislatures/chamber-context";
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

/** The qualified results that name a chamber, as rows of the same shape. */
function resultsOf(elections: readonly QualifiedElection[]) {
  return elections.flatMap(({ election, jurisdiction, results, audit, eventSourceUrl }) => {
    const evidence = audit.fieldEvidence.results;
    if (!election.bodyId || !election.electionDate || !evidence) return [];
    const { bodyId } = election;
    const parties = results.flatMap(({ partyName, partyColor, seatsWon }, i): ChamberPartyRow[] =>
      partyName && seatsWon
        ? [
            {
              id: `${election.id}-${i}`,
              bodyId,
              partyId: `${election.id}-${i}`,
              partyName,
              partyColor,
              seatCount: seatsWon,
              isRulingCoalition: null,
              wikidataQid: null,
              countryIso2: jurisdiction.iso2,
              sourceId: evidence.sourceId,
              sourceUrl: eventSourceUrl,
              sourceLicense: evidence.license,
              sourceRetrievedAt: evidence.retrievedAt ? new Date(evidence.retrievedAt) : null,
            },
          ]
        : [],
    );
    parties.sort((a, b) => b.seatCount - a.seatCount || a.partyName.localeCompare(b.partyName, "en"));
    return parties.length > 0 ? [{ bodyId, votedOn: String(election.electionDate).slice(0, 10), parties }] : [];
  });
}

type Bodies = readonly { id: string; jurisdictionId: string; name: string; chamberType: string | null; totalSeats: number | null }[];

/** Every record that says what a country's party rows can and cannot mean, read together. */
function resolveCountry(bodies: Bodies, rows: readonly ChamberPartyRow[], { elections, outlook, government }: { elections: readonly QualifiedElection[]; outlook: CountryElections | undefined; government: unknown }) {
  const contexts = chamberContexts<ChamberPartyRow>({ bodies, government, elections: outlook ?? { held: [], passed: [] }, results: resultsOf(elections) });
  return resolveChamberCompositions(bodies, rows, contexts);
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
    const bodies = await getLegislativeBodies(jurisdictionId);
    if (bodies.length === 0) return new Map();
    const [rows, elections, outlook, government] = await Promise.all([
      readPartyRows(eq(governmentBodies.jurisdictionId, jurisdictionId)),
      getCountryElections(jurisdictionId),
      getElectionOutlook(jurisdictionId),
      getFactbookGovernmentSection(jurisdictionId),
    ]);
    return resolveCountry(bodies, rows, { elections, outlook, government });
  },
);

/** What a page has read already, so that it is not read twice. */
interface Known {
  /** Leave it out for every country on record. */
  ids?: readonly string[];
  bodies?: Bodies | Promise<Bodies>;
  elections?: readonly QualifiedElection[] | Promise<readonly QualifiedElection[]>;
  outlooks?: ReadonlyMap<string, CountryElections> | Promise<ReadonlyMap<string, CountryElections>>;
}

/** The same compositions for several countries or for all, keyed by body id. */
export async function getAllChamberCompositions({ ids, ...known }: Known = {}): Promise<
  Map<string, LoadedChamberComposition>
> {
  if (ids?.length === 0) return new Map();
  const scope = ids && inArray(governmentBodies.jurisdictionId, [...ids]);
  const elections = Promise.resolve(known.elections ?? getQualifiedElections({ jurisdictionIds: ids }));
  const [bodies, rows, texts, votes, outlooks] = await Promise.all([
    known.bodies ??
      db
        .select({
          id: governmentBodies.id,
          jurisdictionId: governmentBodies.jurisdictionId,
          name: governmentBodies.name,
          chamberType: governmentBodies.chamberType,
          totalSeats: governmentBodies.totalSeats,
        })
        .from(governmentBodies)
        .where(and(isLegislative, scope))
        .orderBy(asc(governmentBodies.hierarchyLevel), asc(governmentBodies.name), asc(governmentBodies.id)),
    readPartyRows(scope),
    getFactbookChamberTexts(ids),
    elections,
    known.outlooks ?? elections.then((read) => getElectionOutlooks({ ids, rows: read })),
  ]);
  const rowsOf = Map.groupBy(rows, ({ bodyId }) => bodyId);
  const votesOf = Map.groupBy(votes, ({ election }) => election.jurisdictionId);
  return new Map(
    [...Map.groupBy(bodies, ({ jurisdictionId }) => jurisdictionId)].flatMap(([id, own]) => [
      ...resolveCountry(own, own.flatMap((body) => rowsOf.get(body.id) ?? []), { elections: votesOf.get(id) ?? [], outlook: outlooks.get(id), government: texts.get(id) }),
    ]),
  );
}
