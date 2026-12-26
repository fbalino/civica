import { factbookDays, partialDate } from "@/lib/country/factbook-elections";
import { chambersOf, lineOf, presidentsSince } from "@/lib/country/factbook-government";
import type { QualifiedElection } from "@/lib/db/queries-elections";
import { chamberCode } from "./turnout";
import { isVoteInBody } from "./votes-in-bodies";

type Row = Pick<QualifiedElection, "election" | "audit" | "results">;

/** How long after a vote its winner takes the post. A first ballot, or a vote inside a parliament, is told by it. */
const UNTIL_OFFICE_DAYS = 60;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/**
 * The votes of one place that a source dates on a day the Factbook
 * contradicts, and that nothing else supports: no result, no turnout, and
 * no president who took office in the days after. Wikidata dates the nominations
 * of a presidential election, a vote that was put off, and one nobody called.
 *
 * The Factbook contradicts a day where it dates the last vote for the same
 * office on another day of that year. For a president it also does where its
 * last vote is of an earlier year, although its edition is newer than the
 * stored day; what it says of a chamber can be older than that. A line whose
 * days cannot be read contradicts nothing.
 */
export function contradictedVotes(rows: readonly Row[], government: unknown, edition: string): ReadonlySet<string> {
  const tookOffice = presidentsSince(government);
  const executive = lineOf(government, "Executive branch", "most recent election date");
  const chambers = chambersOf(government);
  const allDays = chambers.flatMap(({ lastVote }) => factbookDays(lastVote));

  const isContradicted = ({ election, audit, results }: Row): boolean => {
    const day = election.electionDate?.toString().slice(0, 10);
    if (!day || audit.temporalClass !== "historical" || day >= edition || Number(election.turnoutPercent) > 0 || results.length > 0) return false;
    if (audit.normalizedType === "presidential") {
      const last = executive === null ? undefined : partialDate(executive)?.date;
      if (last?.length !== 10 || factbookDays(executive).includes(day) || isVoteInBody(audit.jurisdiction?.slug, "executive", day)) return false;
      const wasFilled = tookOffice.some((since) => since >= day && daysBetween(day, since) <= UNTIL_OFFICE_DAYS);
      return !wasFilled && day.slice(0, 4) >= last.slice(0, 4);
    }
    const slot = chamberCode({ audit }) === "UC" ? "upper" : "lower";
    const entry = chambers.find((chamber) => chamber.slot === slot || (chamber.slot === "only" && slot === "lower"));
    const last = entry?.lastVote ? partialDate(entry.lastVote)?.date : undefined;
    // The source now and then swaps the days of two chambers.
    return last?.length === 10 && last.slice(0, 4) === day.slice(0, 4) && !/ to /.test(entry!.lastVote!) && !allDays.includes(day);
  };
  return new Set(rows.filter(isContradicted).map(({ election }) => election.id));
}
