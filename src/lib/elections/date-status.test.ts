import assert from "node:assert/strict";
import test from "node:test";

import {
  calendarDate,
  DATE_PASSED_LABEL,
  DUE_NO_RESULT_LABEL,
  hasElectionDatePassed,
  passedVoteRemark,
  passedVotesHeading,
  passedVotesSummary,
  splitByElectionDate,
  type FutureElectionDate,
} from "./date-status";

const sourceDated = (electionDate: string | null): FutureElectionDate => ({
  electionDate,
  temporalClass: "source_dated_upcoming",
});

test("a source date is ahead until the day after it", () => {
  assert.equal(hasElectionDatePassed(sourceDated("2026-11-03"), "2026-11-02"), false);
  assert.equal(hasElectionDatePassed(sourceDated("2026-11-03"), "2026-11-03"), false);
  assert.equal(hasElectionDatePassed(sourceDated("2026-11-03"), "2026-11-04"), true);
  assert.equal(hasElectionDatePassed(sourceDated(null), "2026-11-04"), false);
});

test("a term-length estimate passes only when its year has ended", () => {
  const estimate: FutureElectionDate = {
    electionDate: "2026-02-10",
    temporalClass: "projection_due",
  };
  assert.equal(hasElectionDatePassed(estimate, "2026-12-31"), false);
  assert.equal(hasElectionDatePassed(estimate, "2027-01-01"), true);
});

test("the split follows the render date, not the audit's frozen label", () => {
  const rows = ["2026-08-13", "2026-12-05", "2027-05-01"].map(sourceDated);
  const at = (today: string) => {
    const { ahead, passed } = splitByElectionDate(rows, (row) => row, today);
    return [passed.length, ahead.length];
  };
  assert.deepEqual(at("2026-07-12"), [0, 3]);
  assert.deepEqual(at("2026-12-25"), [2, 1]);
  assert.deepEqual(at("2027-05-02"), [3, 0]);
});

test("an estimate whose year has ended is not an election with a passed date", () => {
  const rows: FutureElectionDate[] = [
    { electionDate: "2026-06-30", temporalClass: "projection_due" },
    { electionDate: "2026-12-05", temporalClass: "source_dated_upcoming" },
    { electionDate: "2027-06-30", temporalClass: "projection_due" },
  ];
  const split = splitByElectionDate(rows, (row) => row, "2027-01-02");
  assert.deepEqual(split, {
    ahead: [rows[2]],
    passed: [rows[1]],
    lapsedEstimates: [rows[0]],
  });
});

test("calendar dates are read in UTC", () => {
  assert.equal(calendarDate(new Date("2026-12-24T23:30:00-03:00")), "2026-12-25");
});

test("a vote known only by its year is never called passed before the year ends", () => {
  assert.equal(
    passedVoteRemark({ date: "2026", about: null }, "2026-12-26"),
    "due in that year, no result on record yet",
  );
  assert.equal(
    passedVoteRemark({ date: "2026", about: null }, "2027-01-01"),
    "date passed, no result on record yet",
  );
  assert.equal(
    passedVoteRemark({ date: "2026", about: "spring" }, "2026-12-26"),
    "date passed, no result on record yet",
  );
  assert.equal(
    passedVotesHeading([{ date: "2026-08-13", about: null }], "2026-12-26"),
    DATE_PASSED_LABEL,
  );
  assert.equal(
    passedVotesHeading(
      [{ date: "2026-08-13", about: null }, { date: "2026", about: null }],
      "2026-12-26",
    ),
    DUE_NO_RESULT_LABEL,
  );
  assert.equal(
    passedVotesSummary([{ date: "2026-08-13", when: "August 13, 2026" }], "2026-12-26"),
    "1 date has passed with no result in Civica’s data",
  );
  assert.equal(
    passedVotesSummary(
      [{ date: "2026-08-13", when: "August 13, 2026" }, { date: "2026", when: "2026" }],
      "2026-12-26",
    ),
    "2 elections were due, with no result in Civica’s data",
  );
  assert.equal(
    passedVotesSummary([{ date: "2026", when: "2026" }], "2027-01-01"),
    "1 date has passed with no result in Civica’s data",
  );
});
