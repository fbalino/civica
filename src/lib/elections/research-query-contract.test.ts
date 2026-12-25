import assert from "node:assert/strict";
import test from "node:test";

import { qualifyElectionRecords } from "@/lib/db/queries-elections";
import { classifyJurisdictionStatus } from "@/lib/jurisdictions/status-taxonomy";
import { ELECTION_CORPUS_AUDIT } from "./corpus-audit-runtime";
import type { LiveElectionRecord } from "./corpus-audit-live";

const audited = ELECTION_CORPUS_AUDIT.rows.find(
  (row) =>
    row.disposition === "qualified_event" &&
    row.jurisdiction.slug === "japan" &&
    row.fieldEligibility.results &&
    !row.fieldEligibility.turnout,
)!;

const status = classifyJurisdictionStatus({ slug: "japan", iso3: "JPN" });

/** A live record of the audited election with the given content fingerprint. */
function record(id: string, fingerprint: string): LiveElectionRecord {
  return {
    election: {
      id,
      electionDate: audited.electionDate,
      turnoutPercent: 61,
    },
    jurisdiction: {
      id: audited.jurisdiction.id,
      slug: "japan",
      name: "Japan",
      iso2: "JP",
      iso3: "JPN",
      continent: "Asia",
      type: status.type,
      statusSourceIds: status.sourceIds,
      statusReviewedAt: status.reviewedAt,
      statusNote: status.note,
      administeringJurisdictionIso3: status.administeringJurisdictionIso3,
      statusDisputed: status.disputed,
    },
    results: [{ id: "result", partyName: "Party", seatsWon: 1 }],
    statements: [
      {
        sourceId: audited.evidence.sourceId,
        predicate: "ipu_last_election",
        sourceUrl: "https://example.test/event",
      },
    ],
    fingerprint,
  } as unknown as LiveElectionRecord;
}

test("only elections whose live content matches the audit are read, with audited fields only", () => {
  const fingerprint =
    ELECTION_CORPUS_AUDIT.rowContentFingerprints[audited.rowId];
  const [row] = qualifyElectionRecords([record(audited.rowId, fingerprint)]);
  assert.equal(row.audit, audited);
  assert.equal(row.eventSourceUrl, "https://example.test/event");
  assert.equal(row.results.length, 1);
  // The audit did not qualify this row's turnout.
  assert.equal(row.election.turnoutPercent, null);
});

test("a changed or unknown election fails closed", () => {
  assert.deepEqual(
    qualifyElectionRecords([
      record(audited.rowId, "0".repeat(64)),
      record("00000000-0000-4000-8000-000000000000", "0".repeat(64)),
    ]),
    [],
  );
});
