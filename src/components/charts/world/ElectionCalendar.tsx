import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { formatChartDate } from "@/lib/charts/format";
import { flagLabels } from "@/lib/charts/labels";
import { CHART_TEXT, LAYOUT_WIDTH, round2 } from "@/lib/charts/measure";
import { BRANCH_COLORS, CHART_CONTEXT, CHART_NEUTRAL } from "@/lib/charts/palette";
import { timeScale } from "@/lib/charts/scales";
import { comparePublicLabels, formatPublicDate } from "@/lib/i18n/presentation";
import { insideSentence } from "@/lib/text/votes";
import { ChartFigure, type FigureText } from "../ChartFigure";
import { ChartKey, Legend, type LegendItem } from "../Legend";
import { PlotBar, PlotDot, PlotLabel } from "../marks";
import { Plot } from "../Plot";

export interface Contest {
  id: string;
  country: string;
  /** "Presidential", "Legislative". */
  contest: string;
  /** The branch the vote fills, for its color. Give it for every contest or for none. */
  branch?: "executive" | "legislative";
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
  /** What happens to contests outside the calendar: a list under it, or only the table. The page then says how many there are. */
  outside?: "list" | "table";
}

const BRANCH_NAMES = { executive: "With a vote for the top of the executive", legislative: "Legislature only" } as const;

const start = ({ date }: Contest) => chartDateInterval(date).start;
const byDate = (a: Contest, b: Contest) =>
  start(a) - start(b) || comparePublicLabels(a.country, b.country) || comparePublicLabels(a.contest, b.contest);

const yearOf = ({ date }: { date: ChartDate }) => new Date(chartDateInterval(date).start).getUTCFullYear();

const colorOf = ({ branch }: Contest) => (branch ? BRANCH_COLORS[branch] : CHART_NEUTRAL);

interface DrawnContest {
  contest: Contest;
  month: boolean;
  open: boolean;
  past: boolean;
  /** Dates other sources give, inside the calendar. */
  others: readonly { date: ChartDate; source: string }[];
}

const LINE = CHART_TEXT.line;
/** Between the names and the highest mark. */
const CLEAR = 14;
/** Below the line of the year, for the lower half of a dot. */
const FOOT = 8;
/** A month is a bar this thick. */
const BAR = 6;
/** From one bar to the next over it, and from one dot to the next. */
const STEP = { bar: BAR + 2, dot: 11 } as const;

const monthOf = (date: ChartDate) => String(date).slice(0, 7);

/**
 * How far each mark stands over the line of its year, in pixels. Votes of one
 * month are bars on top of each other, each as long as the month, and votes of
 * one day are dots on top of each other. Nothing moves sideways, where it
 * would point at another date.
 */
export function stackMarks(contests: readonly Pick<Contest, "id" | "date">[]): Map<string, number> {
  const up = new Map<string, number>();
  for (const inMonth of Map.groupBy(contests, ({ date }) => monthOf(date)).values()) {
    const [bars, dots] = [inMonth.filter(({ date }) => String(date).length === 7), inMonth.filter(({ date }) => String(date).length > 7)];
    const seen = new Map<string, number>();
    for (const { id, date } of dots) {
      const under = seen.get(String(date)) ?? 0;
      up.set(id, under * STEP.dot);
      seen.set(String(date), under + 1);
    }
    // Clear of the dots of the same month.
    const from = dots.length > 0 ? Math.max(...seen.values()) * STEP.dot - STEP.dot + BAR : 0;
    bars.forEach(({ id }, i) => up.set(id, from + i * STEP.bar));
  }
  return up;
}

/** One year from January to December, with every contest named over its date. On a phone the names stand in a list by month. */
function Year({ year, contests, marker }: { year: number; contests: readonly DrawnContest[]; marker?: ElectionCalendarProps["marker"] }) {
  const x = timeScale({ domain: [year, year + 1], ticks: 6 });
  const middle = (date: ChartDate) => {
    const { from, to } = x.span(date);
    return (from + to) / 2;
  };
  const up = stackMarks(contests.map(({ contest }) => contest));
  const topOf = ({ contest, month }: DrawnContest) => (up.get(contest.id) as number) + (month ? BAR : 0);
  const tallest = Math.max(0, ...contests.map(topOf));
  const several = (country: string) => contests.filter(({ contest }) => contest.country === country).length > 1;
  const nameOf = ({ contest, month }: DrawnContest) =>
    `${month ? "" : `${new Date(start(contest)).getUTCDate()} `}${contest.country}${several(contest.country) ? `, ${insideSentence(contest.contest)}` : ""}`;
  const names = contests.map((drawn) => ({ key: drawn.contest.id, at: middle(drawn.contest.date), label: nameOf(drawn) }));
  const drawings = [["roomy", flagLabels(names, LAYOUT_WIDTH.roomy)], ["wide", flagLabels(names, LAYOUT_WIDTH.wide)]] as const;
  // The two layouts share a height: that of the one whose names need more lines.
  const lines = Math.max(1, ...drawings.map(([, { lines: needed }]) => needed));
  const height = lines * LINE + CLEAR + tallest + FOOT;
  const units = (pixels: number) => round2((pixels / height) * 100);
  const base = height - FOOT;
  const topOfName = (line: number) => (lines - 1 - line) * LINE;
  return (
    <div className="world-calendar__year">
      <b>{year}</b>
      <div className="world-calendar__drawing">
        <Plot
          height={height}
          x={{ scale: x }}
          rules={marker ? [{ axis: "x", at: x(marker.date), label: marker.label }] : []}
          labels={drawings.map(([name, { labels }]) => (
            <span key={name} className="chart-layer" data-layouts={name}>
              {labels.map(({ key, at, line, align, label }) => (
                <PlotLabel key={key} x={at} y={units(topOfName(line) + LINE / 2)} dx={align === "start" ? 4 : -4} align={align} soft={contests.find(({ contest }) => contest.id === key)?.past}>{label}</PlotLabel>
              ))}
            </span>
          ))}
        >
          <line className="world-calendar__line" x1="0" x2="100%" y1={`${units(base)}%`} y2={`${units(base)}%`} />
          {drawings.map(([name, { labels }]) => (
            <g key={name} className="chart-layer" data-layouts={name}>
              {labels.map(({ key, at, line }) => <line key={key} className="chart-pointer" x1={`${at}%`} x2={`${at}%`} y1={`${units(topOfName(line) + 2)}%`} y2={`${units(base - (up.get(key) as number))}%`} />)}
            </g>
          ))}
          {contests.map(({ contest, open, past, month, others }) => {
            const { from, to } = x.span(contest.date);
            const mark = { color: past ? CHART_CONTEXT : colorOf(contest), mark: contest.id, at: from / 100 };
            const lift = up.get(contest.id) as number;
            return (
              <g key={contest.id} data-mark={contest.id}>
                {others.filter((other) => yearOf(other) === year).map(({ date, source: by }) => <line key={by} className="world-other-date" data-enter="fade" x1={`${round2(middle(date))}%`} x2={`${round2(middle(date))}%`} y1={`calc(100% - ${2 * FOOT}px)`} y2="100%" />)}
                {month ? (
                  <g transform={`translate(0 ${-(FOOT + BAR / 2 + lift)})`}>
                    <PlotBar x0={from} x1={to} y0={100} y1={100.01} thickness={BAR} look={open ? "outline" : "fill"} {...mark} />
                  </g>
                ) : (
                  <g transform={lift > 0 ? `translate(0 ${-lift})` : undefined}>
                    <PlotDot x={(from + to) / 2} y={units(base)} hollow={open} {...mark} />
                  </g>
                )}
              </g>
            );
          })}
        </Plot>
      </div>
      <div className="world-agenda">
        {marker ? <p className="world-soft">{marker.label}</p> : null}
        {contests.length === 0 ? <p className="world-soft">None</p> : null}
        <ul>
          {[...Map.groupBy(contests, ({ contest }) => monthOf(contest.date))].map(([month, votes]) => (
            <li key={month}>
              <span>{formatPublicDate(`${month}-01`, { month: "short" })}</span>
              <span className="world-agenda__votes">
                {/* A month comes after its days: it may be any of them. */}
                {votes.toSorted((a, b) => Number(a.month) - Number(b.month)).map((drawn) => (
                  <span key={drawn.contest.id} data-mark={drawn.contest.id} className={drawn.past ? "world-soft" : undefined}>
                    <ChartKey shape={drawn.month ? (drawn.open ? "frame" : "interval") : drawn.open ? "ring" : "dot"} color={drawn.past ? CHART_CONTEXT : colorOf(drawn.contest)} />
                    {nameOf(drawn)}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * When countries vote, one line for each year and no more precise than the record: a dot is a day, a bar
 * is a month, and a contest known only by its year is listed off the axis,
 * where it cannot look like a date. Marks of one date stand on top of each other. An open mark is a date nobody has settled,
 * and a pale one has passed.
 */
export function ElectionCalendar({ contests, from, to, marker, outside = "list", ...text }: ElectionCalendarProps) {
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
  const years = Array.from({ length: new Date(last - 1).getUTCFullYear() - new Date(first).getUTCFullYear() + 1 }, (_, i) => new Date(first).getUTCFullYear() + i);
  const drawn = dated.map((contest): DrawnContest => ({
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
    ...(["executive", "legislative"] as const).flatMap((branch): LegendItem[] => {
      const names = new Set(drawn.flatMap(({ contest, past }) => (contest.branch === branch && !past ? [contest.contest] : [])));
      // Contests that are named after what is elected share a color, so the key names the branch.
      return names.size === 0 ? [] : [{ label: names.size === 1 ? [...names][0] : BRANCH_NAMES[branch], shape: "box", color: BRANCH_COLORS[branch] }];
    }),
    ...(marker && drawn.some(({ past }) => past) ? [{ label: "Past when read", color: CHART_CONTEXT, shape: drawn.every(({ past, open }) => open || !past) ? ("ring" as const) : ("dot" as const) }] : []),
    ...(drawn.some(({ others }) => others.length > 0) ? [{ label: "Another source’s date", shape: "tick" as const, color: CHART_NEUTRAL }] : []),
  ];
  const saidElsewhere = ({ elsewhere = [] }: Contest) => elsewhere.map(({ date, source: by }) => `${by}: ${formatChartDate(date)}`).join(". ");
  const known = (contest: Contest) => [contest.basis, saidElsewhere(contest)].filter(Boolean).join(". ");

  return (
    <ChartFigure
      {...text}
      legend={<Legend items={legend} />}
      offChart={(outside === "list" ? listed.length : 0) + doubted.length > 0 ? <OffCalendar listed={outside === "list" ? listed : []} doubted={doubted} said={saidElsewhere} /> : undefined}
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
          {years.map((year) => (
            <Year key={year} year={year} contests={drawn.filter(({ contest }) => yearOf(contest) === year)} marker={marker && yearOf(marker) === year ? marker : undefined} />
          ))}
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
  const known = listed.every(({ date }) => chartDateInterval(date).precision !== "year");
  return (
    <>
      {years.length > 0 ? (
        <div className="world-years">
          <div className="world-years__title">{yearOnly ? "Only the year is known" : known ? "Outside the calendar" : "Outside the calendar, or known only by the year"}</div>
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
                        {insideSentence(contest.contest)}
                        {chartDateInterval(contest.date).precision === "year" ? null : `, ${formatChartDate(contest.date).replace(`, ${year}`, "")}`}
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
                {contest.country}, {insideSentence(contest.contest)}: drawn at {formatChartDate(contest.date)} ({contest.basis}). {said(contest)}.
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

