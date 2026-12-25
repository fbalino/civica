import { FigureSection } from "@/components/editorial/FigureSection";
import { NameGroups } from "@/components/editorial/NameGroups";
import { InfoTip } from "@/components/editorial/Tooltip";
import { SourceDot } from "@/components/SourceDot";
import { ElectionCalendar, type Contest } from "@/components/charts/world";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import type { ElectionsPageModel, UpcomingElection } from "@/lib/elections/page-model";
import { Disclosure } from "@/components/editorial/Disclosure";
import { joinWords } from "@/lib/charts/words";
import { plural } from "@/lib/text/plural";
import { comparePublicLabels, formatPublicDate } from "@/lib/i18n/presentation";

export const ESTIMATE_NOTE = "Civica adds the length of the term to the last election. No source has confirmed a date.";

/** The calendar draws at most this many years, from the first with a vote ahead. Later dates are in its table. */
const YEARS_DRAWN = 3;

const typeWords = (type: string | null) => (type === "presidential" ? "Presidential" : "Legislative");
/** What voters, or those who choose for them, fill: a title must not let a president's election pass for a general one. */
const officeWords = (type: string | null) => (type === "presidential" ? "for president" : "for the legislature");

/** The dates ahead that a source gives, on a calendar. Those gone by with no result are folded under it. */
export function VoteCalendar({ model, today }: { model: ElectionsPageModel; today: string }) {
  const { countries, sources, datePassed } = model;
  const ahead = model.upcoming.filter(({ projected, date }) => !projected && date);
  const publisher = sources.find((_, i) => [...ahead, ...datePassed].some(({ source }) => source === i));
  const contest = (row: UpcomingElection, basis: string): Contest => ({
    id: row.id,
    country: countries[row.country].name,
    contest: typeWords(row.type),
    branch: row.type === "presidential" ? "executive" : "legislative",
    date: row.date!,
    basis,
    tentative: true,
  });
  const contests = [
    ...datePassed.filter(({ date }) => date).map((row) => contest(row, DATE_PASSED_LABEL)),
    ...ahead.map((row) => contest(row, row.status === "tentative" ? "Tentative date in the source" : "Date from the source, not verified elsewhere")),
  ];
  if (contests.length === 0) return null;
  const next = ahead[0];
  const yearOf = ({ date }: UpcomingElection) => Number(date!.slice(0, 4));
  const first = next ? yearOf(next) : Number(today.slice(0, 4));
  const near = ahead.filter((row) => yearOf(row) < first + YEARS_DRAWN);
  const later = ahead.length - near.length;
  return (
    <ElectionCalendar
      headingLevel={2}
      lead
      arrival="on-load"
      title={
        next
          ? `The next vote with a date is ${officeWords(next.type)} in ${countries[next.country].name}, on ${formatPublicDate(next.date!, "long")}`
          : "No vote ahead has a date on record"
      }
      description={
        <>
          A source gives the day of {plural(ahead.length, "vote")} ahead
          {later > 0 ? `; ${later === 1 ? "one, further out, is" : `${later}, further out, are`} only in the table` : ""}. It calls{" "}
          {ahead.every(({ status }) => status === "tentative") ? "every one" : "most"} of them tentative, so check with the electoral authority before
          you rely on a day. It does not say where an assembly, and not the voters, chooses the president.
        </>
      }
      source={
        <>
          Source: <a href="https://www.wikidata.org/">Wikidata</a>, CC0. {publisher ? <SourceDot {...publisher} /> : null}
        </>
      }
      notes={datePassed.length > 0 ? <PassedDates model={model} /> : undefined}
      contests={contests}
      outside="table"
      from={String(first)}
      to={String(Math.max(first, ...near.map(yearOf)) + 1)}
      marker={first === Number(today.slice(0, 4)) ? { date: today, label: formatPublicDate(today, "short") } : undefined}
    />
  );
}

function PassedDates({ model: { countries, datePassed } }: { model: ElectionsPageModel }) {
  return (
    <Disclosure look="line" summary={`${plural(datePassed.length, "date")} went by without a result on record`}>
      <ul className="passed-dates">
        {datePassed.map(({ id, country, type, date }) => (
          <li key={id}>
            {date ? formatPublicDate(date, "short") : "Day not on record"}, <a href={`/country/${countries[country].slug}`}>{countries[country].name}</a>, {typeWords(type).toLowerCase()}
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}

/** Years in which a legislature's term runs out. A year is all that is known, so a year is all that is said. */
export function TermsEnding({ model }: { model: ElectionsPageModel }) {
  const projected = model.upcoming.filter((row) => row.projected && row.date);
  const byYear = [...Map.groupBy(projected, ({ date }) => date!.slice(0, 4))].sort(([a], [b]) => a.localeCompare(b));
  const { termOver, countries } = model;
  if (byYear.length === 0) return null;
  const listed = (rows: readonly UpcomingElection[]) =>
    rows
      .map(({ id, country }) => ({ id, name: countries[country].name, href: `/country/${countries[country].slug}` }))
      .sort((x, y) => comparePublicLabels(x.name, y.name));
  // The estimates and the votes they start from are one reading of one source.
  const readOn = model.sources.find(({ source }) => source === "ipu_parline")?.retrievedAt;
  const most = Math.max(...byYear.map(([, rows]) => rows.length));
  const fullest = byYear.flatMap(([year, rows]) => (rows.length === most ? [year] : []));
  return (
    <FigureSection
      id="terms"
      headingLevel={2}
      title={`${plural(most, "legislature")} reach the end of their term in ${fullest[0]}${fullest.length > 1 ? `, and as many in ${joinWords(fullest.slice(1))}` : ", more than in any other year"}`}
      notes={
        <>
          <p>
            For {projected.length + termOver.length} countries Civica holds no date, only the length of the term. {ESTIMATE_NOTE}{" "}
            <InfoTip label="About this estimate" content="Where two chambers have different terms, the year is the lower chamber’s. Early elections and delays are not foreseen." />
          </p>
        </>
      }
      source={
        <>
          Last election and length of term: <a href="https://data.ipu.org/">IPU Parline</a>, CC BY-NC-SA 4.0. The year is a Civica calculation.
        </>
      }
    >
      {termOver.length > 0 ? (
        <NameGroups
          bars={false}
          groups={[{ id: "over", label: "Term over", count: `${plural(termOver.length, "country", "countries")}, no newer vote on record${readOn ? ` on ${formatPublicDate(readOn, "short")}` : ""}`, names: listed(termOver) }]}
        />
      ) : null}
      <NameGroups groups={byYear.map(([year, rows]) => ({ id: year, label: `Est. ${year}`, count: plural(rows.length, "country", "countries"), names: listed(rows) }))} />
    </FigureSection>
  );
}
