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
          turnoutPercent: isEligibleElectionField(election.id, "turnout")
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

/**
 * The only election read path for readers: qualified elections in date order,
 * for the whole corpus or for a few jurisdictions.
 */
export async function getQualifiedElections(
  scope: { jurisdictionIds?: readonly string[] } = {},
): Promise<QualifiedElection[]> {
  return qualifyElectionRecords(await loadLiveElectionRecords(scope));
}

/** One country's qualified elections, read once per page render. */
export const getCountryElections = cache((jurisdictionId: string) =>
  getQualifiedElections({ jurisdictionIds: [jurisdictionId] }),
);
