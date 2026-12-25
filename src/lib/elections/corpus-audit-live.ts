import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  electionResults,
  elections,
  jurisdictions,
  sources,
  statements,
} from "@/lib/db/schema";
import {
  electionCorpusIntegrityFingerprint,
  electionIntegrityFingerprint,
  type ElectionIntegrityContent,
} from "./corpus-audit-integrity";
import { ELECTION_CORPUS_AUDIT } from "./corpus-audit-runtime";
import jurisdictionIdentityArtifact from "./jurisdiction-identity.generated.json";

const isoDate = (value: string | Date | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : null;
const isoInstant = (value: string | Date | null) =>
  value ? new Date(value).toISOString() : null;

const jurisdictionIdentityByElection = new Map(
  jurisdictionIdentityArtifact.rows.map((row) => [row.rowId, row]),
);

/**
 * Stored elections with everything their audit fingerprint covers (identity,
 * result rows, and statements), read once for the whole corpus or for a few
 * jurisdictions. Rows are in election-date order. This is raw evidence:
 * readers use `getQualifiedElections`, which keeps only rows whose
 * fingerprint still matches the checked audit.
 */
export async function loadLiveElectionRecords(
  scope: { jurisdictionIds?: readonly string[] } = {},
) {
  const inScope = scope.jurisdictionIds
    ? inArray(elections.jurisdictionId, [...scope.jurisdictionIds])
    : undefined;
  const scopedIds = db
    .select({ id: elections.id })
    .from(elections)
    .where(inScope);

  const [electionRows, resultRows, statementRows] = await Promise.all([
    db
      .select({
        election: elections,
        jurisdiction: {
          id: jurisdictions.id,
          slug: jurisdictions.slug,
          name: jurisdictions.name,
          iso2: jurisdictions.iso2,
          iso3: jurisdictions.iso3,
          continent: jurisdictions.continent,
          type: jurisdictions.type,
          statusSourceIds: jurisdictions.statusSourceIds,
          statusReviewedAt: jurisdictions.statusReviewedAt,
          statusNote: jurisdictions.statusNote,
          administeringJurisdictionIso3:
            jurisdictions.administeringJurisdictionIso3,
          statusDisputed: jurisdictions.statusDisputed,
        },
      })
      .from(elections)
      .innerJoin(jurisdictions, eq(elections.jurisdictionId, jurisdictions.id))
      .where(inScope)
      .orderBy(asc(elections.electionDate), asc(elections.id)),
    db
      .select()
      .from(electionResults)
      .where(
        inScope ? inArray(electionResults.electionId, scopedIds) : undefined,
      )
      .orderBy(asc(electionResults.id)),
    db
      .select({
        id: statements.id,
        electionId: statements.subjectId,
        predicate: statements.predicate,
        sourceId: statements.sourceId,
        sourceLicense: statements.sourceLicense,
        sourceUrl: statements.sourceUrl,
        retrievedAt: statements.retrievedAt,
        objectValue: statements.objectValue,
        sourceHash: statements.sourceHash,
      })
      .from(statements)
      .where(
        and(
          eq(statements.subjectTable, "elections"),
          inScope ? inArray(statements.subjectId, scopedIds) : undefined,
        ),
      )
      .orderBy(asc(statements.id)),
  ]);
  const resultsByElection = Map.groupBy(resultRows, (row) => row.electionId);
  const statementsByElection = Map.groupBy(
    statementRows,
    (row) => row.electionId,
  );

  return electionRows.map(({ election, jurisdiction }) => {
    const results = resultsByElection.get(election.id) ?? [];
    const electionStatements = statementsByElection.get(election.id) ?? [];
    const content: ElectionIntegrityContent = {
      id: election.id,
      jurisdictionId: election.jurisdictionId,
      jurisdictionStatus: jurisdiction.type,
      electionDate: isoDate(election.electionDate),
      electionType: election.electionType,
      electionName: election.electionName,
      electoralSystem: election.electoralSystem,
      bodyId: election.bodyId,
      turnoutPercent:
        election.turnoutPercent == null
          ? null
          : Number(election.turnoutPercent),
      registeredVoters: election.registeredVoters,
      totalValidVotes: election.totalValidVotes,
      wikidataQid: election.wikidataQid,
      dateConfidence: election.dateConfidence,
      jurisdictionIdentity:
        jurisdictionIdentityByElection.get(election.id) ?? null,
      results: results.map((row) => ({
        id: row.id,
        partyName: row.partyName,
        partyColor: row.partyColor,
        partyWikidataQid: row.partyWikidataQid,
        candidateName: row.candidateName,
        votesCount: row.votesCount,
        votesPercent: row.votesPercent,
        seatsWon: row.seatsWon,
        isWinner: row.isWinner,
      })),
      statements: electionStatements.map((row) => ({
        id: row.id,
        predicate: row.predicate,
        sourceId: row.sourceId,
        sourceLicense: row.sourceLicense,
        sourceUrl: row.sourceUrl,
        retrievedAt: isoInstant(row.retrievedAt)!,
        objectValue: row.objectValue,
        sourceHash: row.sourceHash,
      })),
    };
    return {
      election,
      jurisdiction,
      results,
      statements: electionStatements,
      fingerprint: electionIntegrityFingerprint(content),
    };
  });
}

export type LiveElectionRecord = Awaited<
  ReturnType<typeof loadLiveElectionRecords>
>[number];

export async function loadLiveElectionCorpusFingerprint() {
  const records = await loadLiveElectionRecords();
  const rowFingerprints = Object.fromEntries(
    records.map((row) => [row.election.id, row.fingerprint]),
  );
  const referencedSourceIds = [
    ...new Set(
      records.flatMap((row) =>
        row.statements.map((statement) => statement.sourceId),
      ),
    ),
  ].sort();
  const sourceRows = referencedSourceIds.length
    ? await db
        .select({ id: sources.id, license: sources.license })
        .from(sources)
        .where(inArray(sources.id, referencedSourceIds))
    : [];
  return electionCorpusIntegrityFingerprint({
    rowFingerprints,
    sources: sourceRows,
  });
}

export async function assertLiveElectionCorpusFingerprint() {
  const live = await loadLiveElectionCorpusFingerprint();
  if (live !== ELECTION_CORPUS_AUDIT.baseline.fingerprintSha256) {
    throw new Error(
      `Live election corpus fingerprint ${live} differs from checked audit ${ELECTION_CORPUS_AUDIT.baseline.fingerprintSha256}`,
    );
  }
  return live;
}
