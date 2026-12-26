import { FigureSection } from "@/components/editorial/FigureSection";
import { NameGroups, type NameGroup } from "@/components/editorial/NameGroups";
import { InfoNote } from "@/components/sources/InfoNote";
import { SourceDot } from "@/components/SourceDot";
import { ElectionCalendar, type Contest } from "@/components/charts/world";
import { passedVotesSummary } from "@/lib/elections/date-status";
import type { ElectionsPageModel, UpcomingElection } from "@/lib/elections/page-model";
import { Disclosure } from "@/components/editorial/Disclosure";
import { insideSentence } from "@/lib/text/votes";
import { plural } from "@/lib/text/plural";
import { comparePublicLabels, formatPublicDate } from "@/lib/i18n/presentation";

const ESTIMATE_NOTE = "Civica estimates the year by adding the length of the term to the last election.";

/** The calendar shows this many months from the present one, which fills its rows at every width. Later dates are in its table. */
const MONTHS_SHOWN = 24;
/** "2026-12" and 24 give "2028-12", the month after the last. */
const monthsLater = (month: string, count: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + count)).toISOString().slice(0, 7);

const isStates = ({ territory }: UpcomingElection) => !territory;
/** A day or a month, and not "by January 2028", which is no date in January. */
const hasPlace = ({ date, loose }: UpcomingElection) => date.length > 4 && !loose;

const withPartly = (basis: string, { partly }: UpcomingElection) => (partly ? `${basis}; ${partly}` : basis);

/** The days and months ahead that a source gives, on a calendar. Those gone by with no result are folded under it. */
export function VoteCalendar({ model, today }: { model: ElectionsPageModel; today: string }) {
  const { countries, sources } = model;
  const ahead = model.upcoming.filter((row) => isStates(row) && !row.projected && hasPlace(row));
  const datePassed = model.datePassed.filter(isStates);
  // Dates gone by are named in the fold under the calendar: drawn, they would bury the ones ahead.
  const contests = ahead.map((row): Contest => ({
    id: row.id,
    country: countries[row.country].name,
    contest: row.votes,
    branch: row.branch,
    date: row.date,
    tentative: true,
    ...(row.also ? { basis: withPartly("Wikidata, may change", row), elsewhere: [{ date: row.also, source: "The CIA World Factbook" }] } : { basis: withPartly(row.remark.charAt(0).toUpperCase() + row.remark.slice(1), row) }),
  }));
  if (contests.length === 0) return null;
  // A month that has begun and that nobody has confirmed since the edition was archived may be over.
  const next = ahead.find(({ unconfirmed }) => !unconfirmed);
  const thisMonth = today.slice(0, 7);
  const end = monthsLater(thisMonth, MONTHS_SHOWN);
  const later = ahead.filter(({ date }) => date >= end).length;
  const used = sources.filter((_, i) => [...ahead, ...datePassed].some(({ source }) => source === i));
  return (
    <ElectionCalendar
      headingLevel={2}
      lead
      arrival="on-load"
      title={
        next
          ? `The next election with a known date is in ${countries[next.country].name}, ${next.date.length === 10 ? "on" : "in"} ${next.when}: ${insideSentence(next.votes)}`
          : "No upcoming election has a date yet"
      }
      description={
        <>
          Sources give a day or a month for {plural(ahead.length, "upcoming election")}
          {later > 0 ? `; ${later} more than two years away ${later === 1 ? "is" : "are"} only in the table` : ""}.
        </>
      }
      about={
        <p>
          An indirect election is one in which a parliament or an electoral college votes in place of the public. These dates are not official timetables, so check with the electoral authority before relying on one.
        </p>
      }
      aboutLabel="About these dates"
      source={
        <>
          Sources: <a href="https://github.com/factbook/factbook.json">CIA World Factbook</a>, public domain, and{" "}
          <a href="https://www.wikidata.org/">Wikidata</a>, CC0. {used.map((source) => <SourceDot key={source.source} {...source} />)}
        </>
      }
      notes={datePassed.length > 0 ? <PassedDates countries={countries} datePassed={datePassed} today={today} /> : undefined}
      contests={contests}
      outside="table"
      from={thisMonth}
      to={end}
      marker={{ date: today, label: `As of ${formatPublicDate(today, "long")}` }}
    />
  );
}

function PassedDates({ countries, datePassed, today }: Pick<ElectionsPageModel, "countries" | "datePassed"> & { today: string }) {
  return (
    <Disclosure look="line" summary={passedVotesSummary(datePassed, today)}>
      <ul className="passed-dates">
        {datePassed.map(({ id, country, votes, when }) => (
          <li key={id}>
            {when.charAt(0).toUpperCase() + when.slice(1)}, <a href={`/country/${countries[country].slug}`}>{countries[country].name}</a>, {insideSentence(votes)}
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

/** Elections of which only the year is known: what the Factbook expects, and what Civica counts from the length of a term. */
export function TermsEnding({ model }: { model: ElectionsPageModel }) {
  const { countries } = model;
  const yearOnly = model.upcoming.filter((row) => isStates(row) && !hasPlace(row));
  const expected = yearOnly.filter(({ projected }) => !projected);
  const counted = yearOnly.filter(({ projected }) => projected);
  const over = model.termOver.filter(isStates);
  if (yearOnly.length === 0) return null;
  const listed = (rows: readonly UpcomingElection[]) =>
    rows
      .map(({ id, country, votes, when, date }) => ({ id, name: countries[country].name, href: `/country/${countries[country].slug}`, note: when === date || when.startsWith("Est. ") ? votes : `${votes}, ${when}` }))
      .sort((x, y) => comparePublicLabels(x.name, y.name));
  const byYear = (rows: readonly UpcomingElection[], label: (year: string) => string): NameGroup[] =>
    [...Map.groupBy(rows, ({ date }) => date.slice(0, 4))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([year, votes]) => ({ id: label(year), label: label(year), count: plural(votes.length, "election"), names: listed(votes) }));
  const places = new Set(yearOnly.map(({ country }) => country)).size;
  return (
    <FigureSection
      id="terms"
      headingLevel={2}
      title={`${plural(places, "country has", "countries have")} an election with only a year, not a date`}
      notes={
        <p>
          The CIA World Factbook gives only the year for {plural(expected.length, "election")}. No source gives a date for {plural(counted.length, "election")}, which Civica estimates from the length of the term.
        </p>
      }
      source={
        <div className="source-line-bar">
          <span>
            <a href="https://github.com/factbook/factbook.json">CIA World Factbook</a>,{" "}
            <a href="https://data.ipu.org/">IPU Parline</a>
            {counted.some(({ branch }) => branch === "executive") ? <>, <a href="https://www.wikidata.org/">Wikidata</a></> : null}
          </span>
          <InfoNote label="About this estimate">
            <p>{ESTIMATE_NOTE} Where two chambers have different terms, the year is the lower chamber’s. Early elections and delays are not predicted. An estimated year is a Civica calculation.</p>
            <p>
              Expected years: CIA World Factbook, public domain. Last election and length of term: IPU Parline, CC BY-NC-SA 4.0
              {counted.some(({ branch }) => branch === "executive") ? ", and for presidents Wikidata, CC0, and the CIA World Factbook" : ""}.
            </p>
          </InfoNote>
        </div>
      }
    >
      {over.length > 0 ? (
        <NameGroups
          bars={false}
          groups={[{ id: "over", label: "Term has ended", count: `${plural(over.length, "country", "countries")} with no newer election in Civica’s data`, names: listed(over) }]}
        />
      ) : null}
      {expected.length > 0 ? (
        <>
          <h3>Expected by the CIA World Factbook</h3>
          <NameGroups groups={byYear(expected, (year) => year)} />
        </>
      ) : null}
      {counted.length > 0 ? (
        <>
          <h3>Estimated from the length of the term</h3>
          <NameGroups groups={byYear(counted, (year) => `Est. ${year}`)} />
        </>
      ) : null}
    </FigureSection>
  );
}
