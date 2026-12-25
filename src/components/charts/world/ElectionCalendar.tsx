import type { ReactNode } from "react";

import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { formatChartDate } from "@/lib/charts/format";
import { CHART_NEUTRAL } from "@/lib/charts/palette";
import { timeScale, type TimeScale } from "@/lib/charts/scales";
import { ChartFigure } from "../ChartFigure";
import { Legend, type LegendItem } from "../Legend";
import { PlotBar, PlotDot } from "../marks";
import { RowPlot } from "../RowPlot";

export interface Contest {
  id: string;
  country: string;
  /** "Presidential", "Legislative". */
  contest: string;
  /** No more precise than the record: 2028, "2028-05" or "2028-05-08". */
  date: ChartDate;
  /** Where the date comes from: "Wikidata, tentative", "Projected from the length of the term". */
  basis: string;
  /** Dates that other sources give for the same contest. */
  elsewhere?: readonly { date: ChartDate; source: string }[];
}

export interface ElectionCalendarProps {
  id?: string;
  title: string;
  headingLevel?: 2 | 3 | 4;
  description: ReactNode;
  source: ReactNode;
  notes?: ReactNode;
  contests: readonly Contest[];
  /** The axis runs from the start of `from` to the start of `to`. Contests outside it are listed below. */
  from: ChartDate;
  to: ChartDate;
  /** A line across the calendar, such as the day the records were read. */
  marker?: { date: ChartDate; label: string };
}

const start = ({ date }: Contest) => chartDateInterval(date).start;
const byDate = (a: Contest, b: Contest) =>
  start(a) - start(b) || a.country.localeCompare(b.country, "en") || a.contest.localeCompare(b.contest, "en");

/**
 * When countries vote, no more precise than the record: a dot is a day, a bar
 * is a month, and a contest known only by its year is listed off the axis,
 * where it cannot look like a date.
 */
export function ElectionCalendar({ id, title, headingLevel, description, source, notes, contests, from, to, marker }: ElectionCalendarProps) {
  const sorted = [...contests].sort(byDate);
  const [first, last] = [chartDateInterval(from).start, chartDateInterval(to).start];
  const onAxis = (date: ChartDate) => {
    const { start: at, end, precision } = chartDateInterval(date);
    return precision !== "year" && at >= first && end <= last;
  };
  const dated = sorted.filter(({ date }) => onAxis(date));
  const listed = sorted.filter(({ date }) => !onAxis(date));
  const years = [...new Set(listed.map(({ date }) => String(date).slice(0, 4)))];
  const yearOnly = listed.every(({ date }) => chartDateInterval(date).precision === "year");
  const doubted = sorted.filter(({ elsewhere }) => elsewhere?.length);
  const has = (precision: "day" | "month") => dated.some(({ date }) => chartDateInterval(date).precision === precision);
  const x = timeScale({ domain: [from, to], ticks: 7 });
  const drawnElsewhere = dated.some(({ elsewhere }) => elsewhere?.some(({ date }) => onAxis(date)));
  const legend: LegendItem[] = [
    ...(has("day") ? [{ label: "Day on record", shape: "dot" as const, color: CHART_NEUTRAL }] : []),
    ...(has("month") ? [{ label: "Month on record", shape: "interval" as const, color: CHART_NEUTRAL }] : []),
    ...(drawnElsewhere ? [{ label: "Another source’s date", shape: "ring" as const, color: CHART_NEUTRAL }] : []),
  ];
  const elsewhereText = ({ elsewhere = [] }: Contest) => elsewhere.map(({ date, source: by }) => `${by}: ${formatChartDate(date)}`).join(". ");

  return (
    <ChartFigure
      id={id}
      title={title}
      headingLevel={headingLevel}
      description={description}
      source={source}
      notes={notes}
      legend={legend.length > 1 ? <Legend items={legend} /> : undefined}
      table={{
        columns: [{ label: "Country" }, { label: "Contest" }, { label: "Date" }, { label: "How it is known" }],
        rows: sorted.map((contest) => ({
          id: contest.id,
          cells: [contest.country, contest.contest, formatChartDate(contest.date), [contest.basis, elsewhereText(contest)].filter(Boolean).join(". ")],
        })),
      }}
      marks={dated.map((contest) => ({
        id: contest.id,
        title: contest.country,
        rows: [{ label: contest.contest, value: formatChartDate(contest.date) }],
        note: [contest.basis, elsewhereText(contest)].filter(Boolean).join(". "),
      }))}
    >
      {dated.length > 0 ? (
        <div className="world-calendar">
        <RowPlot
          x={{ scale: x }}
          rule={marker ? { at: x(marker.date), label: marker.label } : undefined}
          rows={dated.map((contest) => ({
            id: contest.id,
            label: <>{contest.country} <span className="world-soft">{contest.contest.toLowerCase()}</span></>,
            value: formatChartDate(contest.date),
            marks: (
              <>
                {contest.elsewhere?.filter(({ date }) => onAxis(date)).map(({ date, source: by }) => <DateMark key={by} x={x} date={date} hollow />)}
                <DateMark x={x} date={contest.date} />
              </>
            ),
          }))}
        />
        </div>
      ) : null}
      {years.length > 0 ? (
        <div className="world-years">
          <div className="world-years__title">{yearOnly ? "Only the year is known" : "Outside the calendar, or known only by the year"}</div>
          {years.map((year) => {
            const inYear = listed.filter(({ date }) => String(date).slice(0, 4) === year);
            return (
              <div key={year} className="world-year">
                <div className="world-year__name">{year} <span className="world-soft">{inYear.length}</span></div>
                <ul>
                  {inYear.map((contest) => (
                    <li key={contest.id}>
                      {contest.country}{" "}
                      <span className="world-soft">
                        {contest.contest.toLowerCase()}
                        {chartDateInterval(contest.date).precision === "year" ? null : `, ${formatChartDate(contest.date)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : null}
      {doubted.length > 0 ? (
        <div className="world-years">
          <div className="world-years__title">How sure is the date: sources disagree on {doubted.length === 1 ? "one contest" : `${doubted.length} contests`}</div>
          <ul className="world-doubts">
            {doubted.map((contest) => (
              <li key={contest.id}>
                {contest.country}, {contest.contest.toLowerCase()}: {formatChartDate(contest.date)} here ({contest.basis.toLowerCase()}).{" "}
                {elsewhereText(contest)}.
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </ChartFigure>
  );
}

function DateMark({ x, date, hollow = false }: { x: TimeScale; date: ChartDate; hollow?: boolean }) {
  const { from, to, precision } = x.span(date);
  return precision === "month" ? (
    <PlotBar x0={from} x1={to} thickness={8} look={hollow ? "outline" : "fill"} />
  ) : (
    <PlotDot x={(from + to) / 2} hollow={hollow} />
  );
}
