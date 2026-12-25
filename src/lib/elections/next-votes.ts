import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { formatChartDate } from "@/lib/charts/format";
import { joinWords } from "@/lib/charts/words";
import type { FactbookVote } from "./factbook-votes";

/** The part of a qualified election row this reads. */
export interface ElectionRecord {
  jurisdiction: { id: string };
  election: { electionDate: string | null; electionType: string | null };
  audit: { temporalClass: string; evidence: { sourceId: string | null } };
  eventSourceUrl: string | null;
}

export type VoteSource = "wikidata" | "cia_factbook" | "ipu_parline";

/** One day or month at the polls in one country. */
export interface NextVote<Country> {
  id: string;
  country: Country;
  /** What is chosen: "President and both chambers". */
  office: string;
  voters: string | null;
  /** A day or a month, as recorded. */
  date: ChartDate;
  /** Where the date comes from, how exact it is, and whether two sources agree. */
  certainty: string;
  /** The publishers named in `certainty`. */
  sources: readonly VoteSource[];
  /** The record of the event itself. */
  recordUrl: string | null;
  /** Expected this month by an edition that is months old: it may be over, or moved. */
  unconfirmed: boolean;
}

/** A vote due in a year, with no month on record. */
export interface YearVote<Country> {
  country: Country;
  year: number;
  /** "president", "legislature": in lower case, to stand after the country. */
  office: string;
  source: VoteSource;
}

export interface NextVotes<Country> {
  /** In date order. */
  dated: NextVote<Country>[];
  /** Countries with a vote due in a year, and no day or month on record for that year. */
  yearOnly: YearVote<Country>[];
}

interface Contest {
  kind: FactbookVote["kind"];
  office: string;
  voters: string | null;
  factbook: ChartDate | null;
  wikidata: { date: string; url: string | null } | null;
}

const start = (date: ChartDate) => chartDateInterval(date).start;
const year = (date: ChartDate) => Number(String(date).slice(0, 4));
const precision = (date: ChartDate) => chartDateInterval(date).precision;
const shownDate = ({ wikidata, factbook }: Contest): ChartDate => wikidata?.date ?? factbook!;
const kindOf = (type: string | null): Contest["kind"] | null =>
  /^president/i.test(type ?? "") ? "executive" : /^legislativ/i.test(type ?? "") ? "chamber" : null;

/**
 * What a country votes on next, from two records: Wikidata's dated events,
 * which the election audit has qualified, and the dates the CIA World Factbook
 * expects. Neither is corrected by the other. Where both date one contest, the
 * day of the record read later is shown and the other is named beside it.
 *
 * The Factbook stopped at one edition. Where the legislature has been elected
 * since, its expected date belongs to the last term, so it counts only if the
 * length of the new term leads to the same year.
 */
export function nextVotes<Country extends { id: string; name: string }>({ countries, factbook, elections, factbookEdition, today }: {
  countries: readonly Country[];
  factbook: ReadonlyMap<string, readonly FactbookVote[]>;
  elections: readonly ElectionRecord[];
  /** The day of the Factbook's edition, "2026-01-23". */
  factbookEdition: string;
  /** "2026-12-25". */
  today: string;
}): NextVotes<Country> {
  const now = start(today);
  const ahead = (date: ChartDate) => chartDateInterval(date).end > now;
  const byCountry = Map.groupBy(elections, ({ jurisdiction }) => jurisdiction.id);

  const read = countries.map((country) => {
    const records = (byCountry.get(country.id) ?? []).flatMap(({ election, audit, eventSourceUrl }) => {
      const kind = kindOf(election.electionType);
      return kind && election.electionDate ? [{ kind, date: election.electionDate.slice(0, 10), of: audit.temporalClass, from: audit.evidence.sourceId, url: eventSourceUrl }] : [];
    });
    const due = records.filter(({ of, from, date }) => of === "projection_due" && from === "ipu_parline" && ahead(year(date))).map(({ kind, date }) => ({ kind, year: year(date) }));
    const dueYears = due.map((each) => each.year);
    const electedSince = records.some(({ kind, of, date }) => kind === "chamber" && of === "historical" && date > factbookEdition);
    const all = factbook.get(country.id) ?? [];
    const expected = all.filter(({ kind, date }) => ahead(date) && (kind === "executive" || !electedSince || dueYears.includes(year(date))));
    const chambers = all.filter(({ kind }) => kind === "chamber").length;

    const contests: Contest[] = expected.map(({ kind, office, voters, date }) => ({ kind, office, voters, factbook: date, wikidata: null }));
    for (const { kind, date, of, from, url } of records) {
      if (of !== "source_dated_upcoming" || from !== "wikidata" || !ahead(date)) continue;
      const same = contests.filter((contest) => contest.kind === kind && !contest.wikidata && Math.abs(year(contest.factbook!) - year(date)) <= 1);
      if (same.length > 0) same.forEach((contest) => { contest.wikidata = { date, url }; });
      else contests.push({ kind, office: kind === "executive" ? "President" : "Legislature", voters: null, factbook: null, wikidata: { date, url } });
    }
    return { country, chambers, contests, due };
  });

  const dated = read.flatMap(({ country, chambers, contests }) => {
    const exact = contests.filter((contest) => precision(shownDate(contest)) !== "year");
    // One trip to the polls: contests of the same month, unless two of them have different days.
    const groups = new Map<string, Contest[]>();
    for (const contest of exact.sort((a, b) => String(shownDate(b)).length - String(shownDate(a)).length)) {
      const date = String(shownDate(contest));
      const key = precision(date) === "day" ? date : ([...groups.keys()].find((each) => each.startsWith(date)) ?? date);
      groups.set(key, [...(groups.get(key) ?? []), contest]);
    }
    return [...groups].map(([date, group]) => describe(country, date, group, chambers, { today, factbookEdition }));
  });
  // A month with no day comes after the days of that month: it may be any of them.
  const end = (date: ChartDate) => chartDateInterval(date).end;
  dated.sort((a, b) => end(a.date) - end(b.date) || start(b.date) - start(a.date) || a.country.name.localeCompare(b.country.name, "en"));

  const yearOnly = read.flatMap(({ country, contests, due }) => {
    const known = new Set(contests.filter((contest) => precision(shownDate(contest)) !== "year").map((contest) => year(shownDate(contest))));
    const printed = contests.filter((contest) => precision(shownDate(contest)) === "year").map((contest) => ({ kind: contest.kind, office: contest.office.toLowerCase(), year: year(shownDate(contest)), source: "cia_factbook" as const }));
    // The length of a term says that a legislature is due, not which chamber.
    const worked = due.filter((each) => !printed.some(({ kind, year: same }) => kind === each.kind && same === each.year));
    return [...Map.groupBy([...printed, ...worked.map(({ kind, year: when }) => ({ kind, office: kind === "chamber" ? "legislature" : "president", year: when, source: "ipu_parline" as const }))], (each) => each.year)]
      .filter(([when]) => !known.has(when))
      .map(([when, votes]) => ({ country, year: when, office: joinWords([...new Set(votes.map(({ office }) => office))]), source: votes[0].source }));
  });
  yearOnly.sort((a, b) => a.year - b.year || a.country.name.localeCompare(b.country.name, "en"));
  return { dated, yearOnly };
}

function officesOf(group: readonly Contest[], chambers: number): string {
  const executive = group.filter(({ kind }) => kind === "executive").map(({ office }) => office);
  const elected = group.filter(({ kind }) => kind === "chamber").map(({ office }) => office);
  const houses = elected.length > 1 && elected.length === chambers ? [elected.length === 2 ? "Both chambers" : "Every chamber"] : elected;
  const lower = (text: string) => (/^(?:Both|Every|Parliament$|Legislature$)/.test(text) ? text.toLowerCase() : text);
  const names = [...executive, ...houses.map((name) => (executive.length > 0 ? lower(name) : name))];
  return names.length > 1 && executive.some((name) => name.includes(" and ")) ? names.join("; ") : joinWords(names);
}

/** One line for contests that are decided in different ways: "Voters; the president by indirect vote". */
function votersOf(group: readonly Contest[]): string | null {
  const said = (kind: Contest["kind"]) => group.filter((contest) => contest.kind === kind).map(({ voters }) => voters).filter((each) => each !== null);
  const [executive] = said("executive");
  const chambers = said("chamber").sort((a, b) => b.length - a.length)[0];
  if (!executive || !chambers || executive === chambers) return executive ?? chambers ?? null;
  const office = group.find(({ kind }) => kind === "executive")!.office.toLowerCase();
  const own = executive.replace(/^Voters, /, "");
  return `${chambers}; the ${office} ${own === executive ? `by ${executive === "Voters" ? "the voters" : executive.toLowerCase()}` : own}`;
}

function describe<Country extends { name: string }>(country: Country, date: string, group: readonly Contest[], chambers: number, { today, factbookEdition }: { today: string; factbookEdition: string }): NextVote<Country> {
  const recorded = group.find(({ wikidata }) => wikidata);
  const other = recorded?.factbook ?? null;
  const day = precision(date) === "day";
  const unconfirmed = !recorded && !day && today.startsWith(date);
  let certainty: string;
  if (recorded) {
    const covers = other !== null && date.startsWith(String(other));
    certainty = `Tentative day, from Wikidata.${other === null ? "" : covers ? (precision(other) === "day" ? " The Factbook gives the same day." : " The Factbook gives the same month.") : ` Sources differ: the Factbook says ${formatChartDate(other)}.`}`;
  } else if (!day) {
    certainty = unconfirmed ? `Expected this month, as of ${formatChartDate(factbookEdition.slice(0, 7))}. Not confirmed since.` : "Month only, from the Factbook.";
  } else {
    const without = group.filter((contest) => precision(shownDate(contest)) !== "day");
    certainty = without.length === 0 ? "Day from the Factbook." : `Day from the Factbook for the ${group.find((contest) => !without.includes(contest))!.office.toLowerCase()}; only the month for the rest.`;
  }
  return {
    id: `${country.name} ${date}`,
    country,
    office: officesOf(group, chambers),
    voters: votersOf(group),
    date,
    certainty,
    sources: [...(recorded ? (["wikidata"] as const) : []), ...(group.some(({ factbook }) => factbook !== null) ? (["cia_factbook"] as const) : [])],
    recordUrl: recorded?.wikidata?.url ?? null,
    unconfirmed,
  };
}
