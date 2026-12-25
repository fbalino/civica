import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { formatChartDate } from "@/lib/charts/format";
import { round2 } from "@/lib/charts/measure";
import { CHART_CONTEXT, CHART_NEUTRAL } from "@/lib/charts/palette";
import { timeScale, type TimeScale } from "@/lib/charts/scales";
import { comparePublicLabels } from "@/lib/i18n/presentation";
import { ChartFigure, type FigureText } from "../ChartFigure";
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
  /** The source calls the date tentative, or nobody has confirmed it. Drawn open, so that it cannot pass for a settled one. */
  tentative?: boolean;
  /** What other sources give for the same contest. A date equal to this one supports it. */
  elsewhere?: readonly { date: ChartDate; source: string }[];
}

export interface ElectionCalendarProps extends FigureText {
  contests: readonly Contest[];
  /** The axis runs from the start of `from` to the start of `to`. Contests outside it are listed below. */
  from: ChartDate;
  to: ChartDate;
  /**
   * The day the records were read, with a label that says so: "Read on Dec 24,
   * 2026". Contests before it are drawn as past.
   */
  marker?: { date: ChartDate; label: string };
}

const start = ({ date }: Contest) => chartDateInterval(date).start;
const byDate = (a: Contest, b: Contest) =>
  start(a) - start(b) || comparePublicLabels(a.country, b.country) || comparePublicLabels(a.contest, b.contest);

/**
 * When countries vote, no more precise than the record: a dot is a day, a bar
 * is a month, and a contest known only by its year is listed off the axis,
 * where it cannot look like a date. An open mark is a date nobody has settled,
 * and a pale one has passed.
 */
export function ElectionCalendar({ contests, from, to, marker, ...text }: ElectionCalendarProps) {
  const sorted = [...contests].sort(byDate);
  const [first, last] = [chartDateInterval(from).start, chartDateInterval(to).start];
  const onAxis = (date: ChartDate) => {
    const { start: at, end, precision } = chartDateInterval(date);
    return precision !== "year" && at >= first && end <= last;
  };
  const dated = sorted.filter(({ date }) => onAxis(date));
  const listed = sorted.filter(({ date }) => !onAxis(date));
  const doubted = sorted.filter((contest) => otherDates(contest).length > 0);
  const isPast = ({ date }: Contest) => marker !== undefined && chartDateInterval(date).end <= chartDateInterval(marker.date).start;
  const x = timeScale({ domain: [from, to], ticks: 7 });
  const drawn = dated.map((contest) => ({
    contest,
    month: chartDateInterval(contest.date).precision === "month",
    open: contest.tentative === true,
    past: isPast(contest),
    others: otherDates(contest).filter(({ date }) => onAxis(date)),
  }));
  const keyOf = (month: boolean, open: boolean): LegendItem => ({
    label: `${month ? "Month" : "Day"} on record${open ? ", tentative" : ""}`,
    shape: month ? (open ? "frame" : "interval") : open ? "ring" : "dot",
    color: CHART_NEUTRAL,
  });
  const legend: LegendItem[] = [
    ...([[false, false], [false, true], [true, false], [true, true]] as const)
      .filter(([month, open]) => drawn.some((each) => each.month === month && each.open === open))
      .map(([month, open]) => keyOf(month, open)),
    ...(marker && drawn.some(({ past }) => past) ? [{ label: "Past when read", color: CHART_CONTEXT, shape: drawn.every(({ past, open }) => open || !past) ? ("ring" as const) : ("dot" as const) }] : []),
    ...(drawn.some(({ others }) => others.length > 0) ? [{ label: "Another source’s date", shape: "tick" as const, color: CHART_NEUTRAL }] : []),
  ];
  const saidElsewhere = ({ elsewhere = [] }: Contest) => elsewhere.map(({ date, source: by }) => `${by}: ${formatChartDate(date)}`).join(". ");
  const known = (contest: Contest) => [contest.basis, saidElsewhere(contest)].filter(Boolean).join(". ");

  return (
    <ChartFigure
      {...text}
      legend={<Legend items={legend} />}
      offChart={listed.length + doubted.length > 0 ? <OffCalendar listed={listed} doubted={doubted} said={saidElsewhere} /> : undefined}
      table={{
        columns: [{ label: "Country" }, { label: "Contest" }, { label: "Date" }, { label: "How it is known" }],
        rows: sorted.map((contest) => ({
          id: contest.id,
          cells: [contest.country, contest.contest, formatChartDate(contest.date), known(contest)],
        })),
      }}
      marks={dated.map((contest) => ({
        id: contest.id,
        title: contest.country,
        rows: [{ label: contest.contest, value: formatChartDate(contest.date) }],
        note: known(contest),
      }))}
    >
      {drawn.length > 0 ? (
        <div className="world-calendar">
          <RowPlot
            x={{ scale: x }}
            rule={marker ? { at: x(marker.date), label: marker.label } : undefined}
            rows={drawn.map(({ contest, open, past, others }) => ({
              id: contest.id,
              label: <>{contest.country} <span className="world-soft">{contest.contest.toLowerCase()}</span></>,
              value: formatChartDate(contest.date),
              marks: (
                <>
                  {others.map(({ date, source: by }) => <OtherDate key={by} x={x} date={date} />)}
                  <DateMark x={x} date={contest.date} open={open} color={past ? CHART_CONTEXT : CHART_NEUTRAL} />
                </>
              ),
            }))}
          />
        </div>
      ) : null}
    </ChartFigure>
  );
}

const otherDates = ({ date, elsewhere = [] }: Contest) => elsewhere.filter((other) => String(other.date) !== String(date));

/** What the axis cannot hold: contests known by their year, those outside the calendar, and dates in dispute. */
function OffCalendar({ listed, doubted, said }: { listed: readonly Contest[]; doubted: readonly Contest[]; said(contest: Contest): string }) {
  const years = [...new Set(listed.map(({ date }) => String(date).slice(0, 4)))];
  const yearOnly = listed.every(({ date }) => chartDateInterval(date).precision === "year");
  return (
    <>
      {years.length > 0 ? (
        <div className="world-years">
          <div className="world-years__title">{yearOnly ? "Only the year is known" : "Outside the calendar, or known only by the year"}</div>
          {years.map((year) => {
            const inYear = listed.filter(({ date }) => String(date).slice(0, 4) === year);
            return (
              <div key={year} className="world-year">
                <div className="world-year__name">{year}, <span className="world-soft">{inYear.length} {inYear.length === 1 ? "contest" : "contests"}</span></div>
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
          <div className="world-years__title">Sources disagree on {doubted.length === 1 ? "one date" : `${doubted.length} dates`}</div>
          <ul className="world-doubts">
            {doubted.map((contest) => (
              <li key={contest.id}>
                {contest.country}, {contest.contest.toLowerCase()}: drawn at {formatChartDate(contest.date)} ({contest.basis}). {said(contest)}.
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/** A dot for a day and a bar for a month, open while the date is tentative. */
function DateMark({ x, date, open, color }: { x: TimeScale; date: ChartDate; open: boolean; color: string }) {
  const { from, to, precision } = x.span(date);
  return precision === "month" ? (
    <PlotBar x0={from} x1={to} thickness={8} look={open ? "outline" : "fill"} color={color} />
  ) : (
    <PlotDot x={(from + to) / 2} hollow={open} color={color} />
  );
}

/** A thin upright mark, so that it cannot be taken for the date in use. */
function OtherDate({ x, date }: { x: TimeScale; date: ChartDate }) {
  const { from, to } = x.span(date);
  const at = `${round2((from + to) / 2)}%`;
  return <line className="world-other-date" data-enter="fade" x1={at} x2={at} y1="15%" y2="85%" />;
}
