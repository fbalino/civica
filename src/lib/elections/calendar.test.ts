import assert from "node:assert/strict";
import test from "node:test";

import { latestLegislativeElection } from "./calendar";
import {
  ELECTION_CORPUS_AUDIT,
  getElectionAuditRow,
  isPrimaryElectionEvent,
} from "./corpus-audit-runtime";

type Row = Parameters<typeof latestLegislativeElection>[0][number];

const LOWER = { id: "lower-house", chamberType: "lower" };
const UPPER = { id: "upper-house", chamberType: "upper" };

// A real event whose two chambers were elected on one day.
const primary = ELECTION_CORPUS_AUDIT.rows.find(
  (row) =>
    row.disposition === "qualified_event" &&
    row.temporalClass === "historical" &&
    row.normalizedType === "legislative" &&
    row.relatedContestRowIds.length > 0,
)!;

function row(id: string, bodyId: string | null, electionDate = primary.electionDate) {
  return {
    election: { id, bodyId, electionDate, electionType: "Legislative" },
    audit: getElectionAuditRow(id),
  } as Row;
}

test("the lower house speaks for two chambers elected on one day", () => {
  const related = primary.relatedContestRowIds[0]!;
  assert.ok(isPrimaryElectionEvent(primary.rowId));
  const upper = row(primary.rowId, UPPER.id);
  const lower = row(related, LOWER.id);

  assert.equal(latestLegislativeElection([upper, lower], [UPPER, LOWER]), lower);
  assert.equal(latestLegislativeElection([lower, upper], [LOWER, UPPER]), lower);
});

test("without a lower-house row the audit's primary row speaks, whatever the order", () => {
  const related = row(primary.relatedContestRowIds[0]!, UPPER.id);
  const event = row(primary.rowId, null);
  assert.equal(latestLegislativeElection([related, event], [LOWER, UPPER]), event);
  assert.equal(latestLegislativeElection([event, related], [LOWER, UPPER]), event);
});

test("a later upper-house election is the latest one", () => {
  const lower = row(primary.relatedContestRowIds[0]!, LOWER.id, "2001-01-01");
  const upper = row(primary.rowId, UPPER.id, "2004-01-01");
  assert.equal(latestLegislativeElection([lower, upper], [LOWER, UPPER]), upper);
  assert.equal(latestLegislativeElection([], [LOWER]), null);
});
