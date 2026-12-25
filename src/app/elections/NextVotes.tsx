import { FigureSection } from "@/components/editorial/FigureSection";
import { NameGroups } from "@/components/editorial/NameGroups";
import { InfoTip } from "@/components/editorial/Tooltip";
import { SourceDot } from "@/components/SourceDot";
import { ElectionCalendar, type Contest } from "@/components/charts/world";
import { DATE_PASSED_LABEL } from "@/lib/elections/date-status";
import type { ElectionsPageModel, UpcomingElection } from "@/lib/elections/page-model";
import { joinWords } from "@/lib/charts/words";
import { comparePublicLabels, formatPublicDate } from "@/lib/i18n/presentation";

export const ESTIMATE_NOTE = "Civica adds the length of the term to the last election. No source has confirmed a date.";

/** The calendar draws this many years after the present one. Later dates are listed under it. */
const YEARS_AHEAD = 2;

const typeWords = (type: string | null) => (type === "presidential" ? "Presidential" : "Legislative");
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Dates a source gives, on a calendar: those ahead, and those gone by with no result yet. */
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
  const year = Number(today.slice(0, 4));
  return (
    <ElectionCalendar
      headingLevel={2}
      lead
      arrival="on-load"
      title={
        next
          ? `The next vote with a date on record is in ${countries[next.country].name}, on ${formatPublicDate(next.date!, "long")}`
          : "No vote ahead has a date on record"
      }
      description={
        <>
          National elections a source gives a day for: {plural(ahead.length, "date")} ahead, {plural(datePassed.length, "date")} gone by without a
          recorded result. The source calls {contests.every(({ basis }) => basis !== "Date from the source, not verified elsewhere") ? "every one" : "most"} of
          them tentative, so check with the electoral authority before you rely on a day.
        </>
      }
      source={
        <>
          Source: <a href="https://www.wikidata.org/">Wikidata</a>, CC0. {publisher ? <SourceDot {...publisher} /> : null}
        </>
      }
      contests={contests}
      from={String([...datePassed, ...ahead][0].date).slice(0, 4)}
      to={String(year + YEARS_AHEAD + 1)}
      marker={{ date: today, label: formatPublicDate(today, "short") }}
    />
  );
}

/** Years in which a legislature's term runs out. A year is all that is known, so a year is all that is said. */
export function TermsEnding({ model }: { model: ElectionsPageModel }) {
  const projected = model.upcoming.filter((row) => row.projected && row.date);
  const byYear = [...Map.groupBy(projected, ({ date }) => date!.slice(0, 4))].sort(([a], [b]) => a.localeCompare(b));
  if (byYear.length === 0) return null;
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
            For {projected.length} countries Civica holds no date, only the length of the term. {ESTIMATE_NOTE}{" "}
            <InfoTip label="About this estimate" content="Where two chambers have different terms, the earlier year is shown. Early elections and delays are not foreseen." />
          </p>
          {model.lapsedEstimates > 0 ? (
            <p>
              {model.lapsedEstimates === 1
                ? "1 estimate is left out because its year has ended and Civica has no newer date."
                : `${model.lapsedEstimates} estimates are left out because their year has ended and Civica has no newer date.`}
            </p>
          ) : null}
        </>
      }
      source={
        <>
          Last election and length of term: <a href="https://data.ipu.org/">IPU Parline</a>, CC BY-NC-SA 4.0. The year is a Civica calculation.
        </>
      }
    >
      <NameGroups
        groups={byYear.map(([year, rows]) => ({
          id: year,
          label: `Est. ${year}`,
          count: plural(rows.length, "country", "countries"),
          names: rows
            .map(({ id, country }) => ({ id, name: model.countries[country].name, href: `/country/${model.countries[country].slug}` }))
            .sort((x, y) => comparePublicLabels(x.name, y.name)),
        }))}
      />
    </FigureSection>
  );
}
