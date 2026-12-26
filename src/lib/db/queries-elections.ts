import { cache } from "react";

import {
  getElectionAuditRow,
  isAuditedProjection,
  isAuditedPublicElection,
  isEligibleElectionField,
} from "@/lib/elections/corpus-audit-runtime";
import {
  loadLiveElectionRecords,
  type LiveElectionRecord,
} from "@/lib/elections/corpus-audit-live";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { contradictedVotes } from "@/lib/elections/contradicted";
import { getFactbookGovernmentSection } from "./queries-factbook";
import { getFactbookLastVotes } from "./queries-factbook-government";
import { buildJurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";

const EVENT_PREDICATES = [
  "ipu_last_election",
  "wikidata_election_date",
  "civica_estimated_next_election",
];

/**
 * Keep only elections whose live content still matches the checked audit, and
 * of those only the fields the audit qualified. An unknown or changed row
 * fails closed.
 */
export function qualifyElectionRecords(records: readonly LiveElectionRecord[]) {
  return records.flatMap((record) => {
    const { election, fingerprint } = record;
    const audit = getElectionAuditRow(election.id);
    if (
      !audit ||
      !(
        isAuditedPublicElection(election.id, fingerprint) ||
        isAuditedProjection(election.id, fingerprint)
      )
    ) {
      return [];
    }
    const eventStatement = record.statements.find(
      (statement) =>
        statement.sourceId === audit.evidence.sourceId &&
        EVENT_PREDICATES.includes(statement.predicate),
    );
    return [
      {
        election: {
          ...election,
          // A stored 0 is a vote no voter was called to: a parliament's.
          turnoutPercent:
            isEligibleElectionField(election.id, "turnout") &&
            Number(election.turnoutPercent) > 0
              ? election.turnoutPercent
              : null,
        },
        jurisdiction: {
          ...record.jurisdiction,
          status: buildJurisdictionStatusPresentation(record.jurisdiction),
        },
        results: isEligibleElectionField(election.id, "results")
          ? record.results
          : [],
        audit,
        eventSourceUrl: eventStatement?.sourceUrl ?? null,
        statements: record.statements,
      },
    ];
  });
}

export type QualifiedElection = ReturnType<
  typeof qualifyElectionRecords
>[number];

interface ElectionScope {
  jurisdictionIds?: readonly string[];
  /** Already-read Factbook Government sections by jurisdiction id. */
  governments?: ReadonlyMap<string, unknown> | Promise<ReadonlyMap<string, unknown>>;
}

/** The qualified rows, and which of them the Factbook contradicts while nothing else on record supports them. */
async function readQualified(scope: ElectionScope) {
  const [records, factbook] = await Promise.all([
    loadLiveElectionRecords(scope),
    scope.governments ?? getFactbookLastVotes(scope.jurisdictionIds),
  ]);
  const rows = qualifyElectionRecords(records);
  const contradicted = new Set([...Map.groupBy(rows, ({ election }) => election.jurisdictionId)].flatMap(([id, own]) => [...contradictedVotes(own, factbook.get(id), CIA_FACTBOOK_RETRIEVED_AT)]));
  return { rows, contradicted };
}

/** Whether every page and file leaves a stored vote out for that reason. */
export const isContradictedElection = async (id: string, jurisdictionId: string): Promise<boolean> => (await readQualified({ jurisdictionIds: [jurisdictionId] })).contradicted.has(id);

/**
 * The only election read path for readers: qualified elections in date order,
 * for the whole corpus or for a few jurisdictions, without the votes the
 * Factbook contradicts and nothing else on record supports.
 */
export async function getQualifiedElections(
  scope: ElectionScope = {},
): Promise<QualifiedElection[]> {
  const { rows, contradicted } = await readQualified(scope);
  return rows.filter(({ election }) => !contradicted.has(election.id));
}

/** One country's qualified elections, read once per page render. */
export const getCountryElections = cache((jurisdictionId: string) =>
  getQualifiedElections({
    jurisdictionIds: [jurisdictionId],
    governments: getFactbookGovernmentSection(jurisdictionId).then(
      (government) => new Map([[jurisdictionId, government]]),
    ),
  }),
);
