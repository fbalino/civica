import type { CSSProperties, ReactNode } from "react";

import {
  ChartFigure,
  Legend,
  Plot,
  PlotAnchor,
  PlotBar,
  PlotDot,
  RowPlot,
  type ChartFigureProps,
  type ChartMark,
  type ChartTable,
} from "@/components/charts";
import {
  CHART_CONTEXT,
  CHART_INTERVAL,
  CHART_NEUTRAL,
  CHART_SELECTED,
  chartDateInterval,
  estimateTextWidth,
  formatChartDate,
  LAYOUT_WIDTH,
  round2,
  timeScale,
} from "@/lib/charts";
import { layoutStems, sortHolders, STEM_LEAD, timeInOffice, type DatedHolder, type OfficeHolder } from "./holders";

export interface TenureProps extends Pick<ChartFigureProps, "id" | "title" | "headingLevel" | "description" | "source"> {
  people: readonly OfficeHolder[];
  /** The day the record was read, "2026-12-08". Lines end here, not at today's date. */
  asOf: string;
  notes?: ReactNode;
}

const NOBODY = { status: "missing", reason: "The record has no start date for anyone in this list." } as const;
const describe = ({ name, office, place }: OfficeHolder) => [name, office, place].filter(Boolean).join(", ");

function tenureFigure({ people, asOf, notes, ...frame }: TenureProps) {
  const groups = sortHolders(people, asOf);
  const { dated, undated, upcoming } = groups;
  const several = people.some(({ place }) => place);
  const offices = people.some(({ office }) => office);
  const marks: ChartMark[] = dated.map((person) => ({
    id: person.id,
    title: person.name,
    rows: [
      ...(person.place ? [{ label: "Country", value: person.place }] : []),
      { label: "Since", value: formatChartDate(person.start) },
      { label: "Time in office", value: timeInOffice(person.start, asOf) },
    ],
    note: person.office,
  }));
  const table: ChartTable = {
    columns: [{ label: "Name" }, ...(several ? [{ label: "Country" }] : []), ...(offices ? [{ label: "Office" }] : []), { label: "In office since" }, { label: "Time in office" }],
    rows: [...dated, ...upcoming, ...undated].map((person) => ({
      id: person.id,
      cells: [
        person.name,
        ...(several ? [person.place ?? "Not recorded"] : []),
        ...(offices ? [person.office ?? "Not recorded"] : []),
        person.start === null ? "Start date not recorded" : formatChartDate(person.start),
        person.start === null ? "Not known" : upcoming.includes(person as DatedHolder) ? "Not yet started" : timeInOffice(person.start, asOf),
      ],
    })),
  };
  const firstYear = dated.length > 0 ? new Date(chartDateInterval(dated[0].start).start).getUTCFullYear() : 0;
  return { ...groups, firstYear, figure: { ...frame, marks, table, notes: <><p>Time in office is Civica’s count from the recorded start date to {formatChartDate(asOf)}.</p>{notes}</> } };
}

/** People the axis cannot hold, in words. An unknown start gets no mark that could look like a length. */
function OffAxis({ undated, upcoming }: { undated: readonly OfficeHolder[]; upcoming: readonly DatedHolder[] }) {
  if (undated.length + upcoming.length === 0) return null;
  return (
    <dl className="tenure-off">
      {undated.length > 0 ? (
        <div>
          <dt>No start date on record</dt>
          {undated.map((person) => <dd key={person.id}>{describe(person)}</dd>)}
        </div>
      ) : null}
      {upcoming.length > 0 ? (
        <div>
          <dt>Takes office later</dt>
          {upcoming.map((person) => <dd key={person.id}>{describe(person)}, {formatChartDate(person.start)}</dd>)}
        </div>
      ) : null}
    </dl>
  );
}

/**
 * The people in office in one country, one row each, from the day they started
 * to the day of the record. A start known only to the month gets an open dot,
 * and one known only to the year the pale stretch it could fall in.
 */
export function TenureTimeline(props: TenureProps) {
  const { dated, undated, upcoming, firstYear, figure } = tenureFigure(props);
  if (dated.length === 0) return <ChartFigure {...figure} absence={NOBODY} />;
  const x = timeScale({ domain: [firstYear, props.asOf], ticks: 5 });
  const precisions = new Set(dated.map(({ start }) => chartDateInterval(start).precision));
  const inexact = precisions.has("month") || precisions.has("year");
  return (
    <ChartFigure
      {...figure}
      legend={
        inexact ? (
          <Legend
            title="Start recorded to the"
            items={[
              ...(precisions.has("day") ? [{ label: "day", shape: "dot" as const }] : []),
              ...(precisions.has("month") ? [{ label: "month", shape: "ring" as const }] : []),
              ...(precisions.has("year") ? [{ label: "year", color: CHART_INTERVAL, shape: "interval" as const }] : []),
            ]}
          />
        ) : undefined
      }
    >
      <RowPlot
        x={{ scale: x }}
        rowHeight={44}
        valueTitle="In office since"
        rows={dated.map((person) => {
          const start = x.span(person.start);
          const color = person.selected ? CHART_SELECTED : CHART_NEUTRAL;
          const until = Math.min(start.to, 100);
          const from = { day: start.from, month: (start.from + until) / 2, year: until }[start.precision];
          return {
            id: person.id,
            label: (
              <>
                {person.name}
                {person.office || person.place ? <span className="tenure-office">{[person.office, person.place].filter(Boolean).join(", ")}</span> : null}
              </>
            ),
            value: formatChartDate(person.start),
            selected: person.selected,
            marks: (
              <>
                <PlotBar x0={from} x1={100} thickness={4} color={color} />
                {start.precision === "year" ? (
                  <PlotBar x0={start.from} x1={until} thickness={10} color={CHART_INTERVAL} />
                ) : (
                  <PlotDot x={from} color={color} hollow={start.precision === "month"} />
                )}
              </>
            ),
          };
        })}
      />
      <OffAxis undated={undated} upcoming={upcoming} />
    </ChartFigure>
  );
}

const HEIGHT = { wide: 400, narrow: 380 } as const;

/**
 * Hundreds of officeholders at once: one stem each, hanging from the day of
 * the record down to the day they started, longest at the left. The longest
 * are named; everyone else is one hover, tap or table row away.
 */
export function TenureOverview({ named = 8, ...props }: TenureProps & { /** How many of the longest to name. */ named?: number }) {
  const { dated, undated, upcoming, firstYear, figure } = tenureFigure(props);
  if (dated.length === 0) return <ChartFigure {...figure} absence={NOBODY} />;
  const y = timeScale({ domain: [firstYear, props.asOf], axis: "y", ticks: 6 });
  const stems = dated.map((person, i) => ({
    key: person.id,
    x: round2(((i + 0.5) / dated.length) * 100),
    y: y(person.start),
    label: [person.name, person.place, chartDateInterval(person.start).isoStart.slice(0, 4)].filter(Boolean).join(", "),
  }));
  const chosen = dated.find(({ selected }) => selected)?.id;
  const gutter = Math.max(...y.ticks.map(({ label }) => estimateTextWidth(label))) + 8;
  const place = (width: number, height: number) => layoutStems(stems, { named, selected: chosen, width: width - gutter, height });
  const layouts = { wide: place(LAYOUT_WIDTH.wide, HEIGHT.wide), narrow: place(LAYOUT_WIDTH.narrow, HEIGHT.narrow) };
  const last = stems[Math.min(named, stems.length) - 1];
  const chosenStem = stems.slice(named).find(({ key }) => key === chosen);
  const colorOf = (key: string) => (key === chosen ? CHART_SELECTED : CHART_CONTEXT);
  return (
    <ChartFigure {...figure}>
      <div
        className="tenure-overview"
        style={{ "--tenure-spare": `${layouts.wide.spare}px`, "--tenure-spare-narrow": `${layouts.narrow.spare}px` } as CSSProperties}
      >
        <div className="chart-axis-title tenure-overview__now">{dated.length} with a start date, as recorded on {formatChartDate(props.asOf)}</div>
        <Plot
          height={HEIGHT.wide}
          heightNarrow={HEIGHT.narrow}
          y={{ scale: y }}
          labels={
            <>
              {layouts.wide.labels.map((label, i) => (
                <span
                  key={label.key}
                  className="tenure-name"
                  data-selected={label.key === chosen ? "" : undefined}
                  style={{ left: `calc(${last.x}% + ${STEM_LEAD}px)`, "--chart-y": `${label.top}px`, "--chart-y-narrow": `${layouts.narrow.labels[i].top}px` } as CSSProperties}
                >
                  {stems[i].label}
                </span>
              ))}
              {chosenStem ? <SelectedName stem={chosenStem} layouts={layouts} /> : null}
            </>
          }
        >
          {(["wide", "narrow"] as const).map((layout) => {
            const chosenAt = layouts[layout].selected;
            return (
              <g key={layout} className="time-lead" data-layout={layout}>
                {layouts[layout].labels.map(({ key, top }, i) => (
                  <Lead key={key} from={stems[i]} to={last.x} top={top} />
                ))}
                {chosenStem && chosenAt ? <line x1={`${chosenStem.x}%`} x2={`${chosenStem.x}%`} y1={`${chosenStem.y}%`} y2={chosenAt.y - chosenAt.half - 1} /> : null}
              </g>
            );
          })}
          {/* Full-height stops, so a pointer finds a person by position along the row and not by the nearest long stem. */}
          {stems.map(({ key, x }) => <PlotAnchor key={key} x={x} mark={key} />)}
          {stems.map(({ key, x, y: at }) => (
            <line key={key} className="tenure-stem" x1={`${x}%`} x2={`${x}%`} y1="0" y2={`${at}%`} stroke={colorOf(key)} data-mark={key} data-selected={key === chosen ? "" : undefined} />
          ))}
          <line className="tenure-now" x1="0" x2="100%" y1="0" y2="0" />
        </Plot>
      </div>
      <OffAxis undated={undated} upcoming={upcoming} />
    </ChartFigure>
  );
}

/** From the foot of a stem to its name: down at the stem, then across to the names. */
function Lead({ from, to, top }: { from: { x: number; y: number }; to: number; top: number }) {
  return (
    <>
      <line x1={`${from.x}%`} x2={`${from.x}%`} y1={`${from.y}%`} y2={top} />
      <line x1={`${from.x}%`} x2={`${to}%`} y1={top} y2={top} />
      <rect x={`${to}%`} width={STEM_LEAD - 4} y={top - 0.5} height="1" />
    </>
  );
}

function SelectedName({ stem, layouts }: { stem: { x: number; label: string }; layouts: Record<"wide" | "narrow", ReturnType<typeof layoutStems>> }) {
  return (["wide", "narrow"] as const).map((layout) => {
    const at = layouts[layout].selected;
    if (!at) return null;
    return (
      <span key={layout} className="time-only" data-layout={layout}>
        <span className="tenure-chosen" style={{ left: `calc(${stem.x}% + ${at.dx}px)`, top: `${at.y}px` }}>{stem.label}</span>
      </span>
    );
  });
}

