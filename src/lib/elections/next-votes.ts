import { joinWords } from "@/lib/charts/words";
import { isUnconfirmed, remarkOn, votesInWords, votingDays, whenInWords, type CountryElections, type ElectionLine } from "@/lib/country/elections";

/** The three publishers behind the dates of votes ahead. */
export type VoteSource = "wikidata" | "cia_factbook" | "ipu_parline";

/** One day or month at the polls in one country, for a list of all countries. */
export interface NextVote<Country> {
  id: string;
  country: Country;
  /** What is voted on: "Presidential and Senate elections". */
  votes: string;
  /** "August 10, 2027", "By January 2028". */
  when: string;
  year: number;
  /** Where the date comes from, how exact it is, and whether two sources differ. */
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
  kind: "presidential" | "executive" | "legislative";
  source: string | null;
}

export interface NextVotes<Country> {
  /** In date order. */
  dated: NextVote<Country>[];
  /** Votes of which only the year is known. */
  yearOnly: YearVote<Country>[];
  /** The next one of each country, however exactly it is dated, by country id. */
  next: Map<string, NextVote<Country>>;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function certaintyOf(day: readonly ElectionLine[], unconfirmed: boolean): string {
  const [first] = day;
  if (unconfirmed) return "Expected this month, and not confirmed since.";
  const said = [`${capital(remarkOn(first) ?? "")}.`];
  if (first.state === "dated" && first.factbook && !first.also) said.push(`The CIA World Factbook gives the same ${first.factbook.date.length === 10 ? "day" : first.factbook.date.length === 7 ? "month" : "year"}.`);
  const less = day.filter(({ date }) => date.length < first.date.length);
  if (less.length > 0) said.push(`Only the month is known for the ${votesInWords(less, true)}.`);
  return said.join(" ");
}

/**
 * The votes ahead of many countries in one list. When a country votes is read
 * by `electionOutlook`, as on every page; this only puts countries together.
 */
export function nextVotes<Country extends { id: string; name: string }>(countries: readonly Country[], outlooks: ReadonlyMap<string, Pick<CountryElections, "ahead">>, today: string): NextVotes<Country> {
  const days = countries.flatMap((country) => votingDays(outlooks.get(country.id)?.ahead ?? []).map((day) => ({ country, day })));
  // A month comes after the days of that month: it may be any of them.
  const order = ({ day: [first] }: (typeof days)[number]) => first.date.padEnd(10, "~");
  days.sort((a, b) => order(a).localeCompare(order(b)) || a.country.name.localeCompare(b.country.name, "en"));
  const vote = ({ country, day }: (typeof days)[number]): NextVote<Country> => {
    const [first] = day;
    const unconfirmed = isUnconfirmed(first, today);
    return {
      id: `${country.name} ${first.date}`,
      country,
      votes: votesInWords(day),
      when: capital(whenInWords(first)),
      year: Number(first.date.slice(0, 4)),
      certainty: certaintyOf(day, unconfirmed),
      sources: [...new Set(day.flatMap(({ source, factbook }) => [source, factbook && ("cia_factbook" as const)]).filter((source) => source !== null))] as VoteSource[],
      recordUrl: first.url,
      unconfirmed,
    };
  };
  const next = new Map<string, NextVote<Country>>();
  for (const each of days) if (!next.has(each.country.id)) next.set(each.country.id, vote(each));
  return {
    next,
    dated: days.filter(({ day }) => day[0].date.length > 4).map(vote),
    yearOnly: days.flatMap(({ country, day }) =>
      day[0].date.length === 4
        ? day.map(({ date, office, name, source }): YearVote<Country> => ({ country, year: Number(date), kind: office !== "executive" ? "legislative" : name === "Presidential election" ? "presidential" : "executive", source }))
        : [],
    ),
  };
}

const KINDS = { presidential: "a presidential election", executive: "a vote for the head of government", legislative: "a legislative election" } as const;

/** "A presidential election in Fiji and Latvia; a legislative election in Micronesia". */
export const dueInWords = (votes: readonly YearVote<{ name: string }>[]): string =>
  capital(
    (["presidential", "executive", "legislative"] as const)
      .map((kind) => ({ kind, names: [...new Set(votes.filter((vote) => vote.kind === kind).map(({ country }) => country.name))] }))
      .filter(({ names }) => names.length > 0)
      .map(({ kind, names }) => `${KINDS[kind]} in ${joinWords(names)}`)
      .join("; "),
  );
