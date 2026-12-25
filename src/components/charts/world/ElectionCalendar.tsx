import { chartDateInterval, type ChartDate } from "@/lib/charts/dates";
import { formatChartDate } from "@/lib/charts/format";
import { BRANCH_COLORS, CHART_CONTEXT, CHART_NEUTRAL } from "@/lib/charts/palette";
import { comparePublicLabels, formatPublicDate } from "@/lib/i18n/presentation";
import { insideSentence } from "@/lib/text/votes";
import { ChartFigure, type FigureText } from "../ChartFigure";
import { ChartKey, Legend, type LegendItem } from "../Legend";
import { PlotBar } from "../marks";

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
  /** The first month, and the month after the last: "2026-12" and "2028-12" are two years. Contests outside them are listed below. */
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

const colorOf = ({ branch }: Contest) => (branch ? BRANCH_COLORS[branch] : CHART_NEUTRAL);

interface DrawnContest {
  contest: Contest;
  month: boolean;
  open: boolean;
  past: boolean;
  others: readonly { date: ChartDate; source: string }[];
}

const monthOf = (date: ChartDate) => String(date).slice(0, 7);

/** Every month from the one `from` falls in to the last before `to`: "2026-12", "2027-01". */
export function monthsBetween(from: ChartDate, to: ChartDate): string[] {
  const [first, last] = [from, to].map((date) => new Date(chartDateInterval(date).start));
  const count = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth();
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i)).toISOString().slice(0, 7));
}

const keyShape = ({ month, open }: Pick<DrawnContest, "month" | "open">) => (month ? (open ? "frame" : "interval") : open ? "ring" : "dot");
const markColor = ({ contest, past }: Pick<DrawnContest, "contest" | "past">) => (past ? CHART_CONTEXT : colorOf(contest));
/** "Senate (indirect)": under a country in a calendar of elections, the word itself says nothing. */
const kindOf = ({ contest }: Contest) => contest.replace(/ elections?\b/g, "");

/** One month: how many votes, as a number and as a bar of one piece each, and then every vote with its day where one is known. */
function Month({ month, votes, elsewhere, several, most, first, marker }: {
  month: string;
  votes: readonly DrawnContest[];
  /** Votes of other months that another source puts in this one. */
  elsewhere: readonly { contest: Contest; date: ChartDate; source: string }[];
  /** Countries that vote more than once in the calendar: also a phone says what each of their votes is for. */
  several: ReadonlySet<string>;
  /** The most votes in any month: the length of a whole bar. */
  most: number;
  /** The first cell, and every January, says the year on a phone. */
  first: boolean;
  marker?: string;
}) {
  const start = `${month}-01`;
  return (
    <li className="world-month" data-first={first ? "" : undefined}>
      <div className="world-month__head">
        <b className="world-month__long">{formatPublicDate(start, { month: "long" })}</b>
        <span className="world-month__short">{formatPublicDate(start, { month: "short" })}</span>
        <span className="world-month__year">{month.slice(0, 4)}</span>
        {votes.length > 0 ? <span className="world-month__count">{votes.length}<span className="sr-only"> {votes.length === 1 ? "vote" : "votes"}</span></span> : null}
      </div>
      <svg className="chart-svg world-month__bar" width="100%" aria-hidden="true" focusable="false">
        {votes.toSorted((a, b) => Number(b.contest.branch === "executive") - Number(a.contest.branch === "executive")).map((vote, i) => (
          <PlotBar key={vote.contest.id} x0={(i / most) * 100} x1={((i + 1) / most) * 100} color={markColor(vote)} at={i / most} />
        ))}
      </svg>
      <div className="world-month__votes">
        {marker ? <p className="world-soft">{marker}</p> : null}
        {votes.length + elsewhere.length === 0 ? <p className="world-soft">None on record</p> : null}
        <ul>
          {/* A month comes after its days: it may be any of them. */}
          {votes.toSorted((a, b) => Number(a.month) - Number(b.month)).map((vote) => (
            <li key={vote.contest.id} data-mark={vote.contest.id} data-past={vote.past ? "" : undefined} data-differs={vote.others.length > 0 ? "" : undefined}>
              <ChartKey shape={keyShape(vote)} color={markColor(vote)} />
              <span className="world-month__day">{vote.month ? null : new Date(chartDateInterval(vote.contest.date).start).getUTCDate()}</span>
              <span className="world-month__what">
                <span>{vote.contest.country}</span>{" "}
                <span className="world-month__kind" data-needed={several.has(vote.contest.country) ? "" : undefined}>{kindOf(vote.contest)}</span>
                {vote.others.map(({ date, source: by }) => (
                  <span key={by} className="world-month__other"><ChartKey shape="tick" /> {by}: {formatChartDate(date)}</span>
                ))}
              </span>
            </li>
          ))}
          {elsewhere.map(({ contest, date, source: by }) => (
            <li key={`${contest.id} ${by}`} data-differs="">
              <ChartKey shape="tick" />
              <span className="world-month__day">{chartDateInterval(date).precision === "day" ? new Date(chartDateInterval(date).start).getUTCDate() : null}</span>
              <span className="world-month__what">
                <span className="world-soft">{contest.country}</span>{" "}
                <span className="world-month__other">{by}, for the vote {chartDateInterval(contest.date).precision === "day" ? "on" : "in"} {formatChartDate(contest.date)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

/**
 * When countries vote, a cell for each month, so that a crowded one is seen at once. A vote is written no
 * more exactly than the record: a round mark has its day, a long one only the month, and a contest known
 * only by its year is listed under the calendar, where it cannot look like a date. An open mark is a date
 * nobody has settled, and a pale one has passed. A date another source gives has a mark of its own, under
 * the vote and in its own month. On a phone the same months are a list.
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
  const drawn = dated.map((contest): DrawnContest => ({
    contest,
    month: chartDateInterval(contest.date).precision === "month",
    open: contest.tentative === true,
    past: isPast(contest),
    others: otherDates(contest),
  }));
  const inMonth = Map.groupBy(drawn, ({ contest }) => monthOf(contest.date));
  const most = Math.max(1, ...[...inMonth.values()].map(({ length }) => length));
  const months = monthsBetween(from, to);
  const several = new Set([...Map.groupBy(drawn, ({ contest }) => contest.country)].flatMap(([country, { length }]) => (length > 1 ? [country] : [])));
  const keyOf = (month: boolean, open: boolean): LegendItem => ({
    label: `${month ? "Month" : "Day"} on record${open ? ", tentative" : ""}`,
    shape: keyShape({ month, open }),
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
        <ol className="world-months">
          {months.map((month, i) => (
            <Month
              key={month}
              month={month}
              votes={inMonth.get(month) ?? []}
              elsewhere={drawn.flatMap(({ contest, others }) => others.filter(({ date }) => monthOf(date) === month && monthOf(contest.date) !== month).map((other) => ({ contest, ...other })))}
              several={several}
              most={most}
              first={i === 0 || month.endsWith("-01")}
              marker={marker && monthOf(marker.date) === month ? marker.label : undefined}
            />
          ))}
        </ol>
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

