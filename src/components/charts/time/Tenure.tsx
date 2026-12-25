import {
  ChartFigure,
  Legend,
  Plot,
  PlotBar,
  PlotDot,
  PlotLabel,
  RowPlot,
  type ChartMark,
  type ChartTable,
  type FigureText,
} from "@/components/charts";
import {
  CHART_INTERVAL,
  CHART_AMOUNT,
  CHART_AMOUNT_SOFT,
  CHART_AMOUNT_STRONG,
  CHART_SELECTED,
  CHART_TEXT,
  chartDateInterval,
  formatChartDate,
  LAYOUT_WIDTH,
  round2,
  timeScale,
} from "@/lib/charts";
import { CALLOUT_GAP, pileByYear, placeCallouts, sortHolders, timeInOffice, type DatedHolder, type OfficeHolder, type YearPile } from "./holders";

export interface TenureProps extends FigureText {
  people: readonly OfficeHolder[];
  /** The day the record was read, "2026-12-08". Lines end here, not at today's date. */
  asOf: string;
}

const NOBODY = { status: "missing", reason: "The record has no start date for anyone in this list." } as const;
/** The country after the name, unless the name says it: "Felipe VI of Spain". */
const withPlace = (name: string, place?: string) => (place === undefined || name.includes(place) ? name : `${name}, ${place}`);
/** The place is left out where the name or the office already says it. */
const describe = ({ name, office, place }: OfficeHolder) => [name, office, place && `${name} ${office}`.includes(place) ? undefined : place].filter(Boolean).join(", ");

function tenureFigure({ people, asOf, notes, ...frame }: TenureProps) {
  const { dated, undated, upcoming } = sortHolders(people, asOf);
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
  const offChart = undated.length + upcoming.length > 0 ? <OffAxis undated={undated} upcoming={upcoming} /> : undefined;
  return { dated, firstYear, figure: { ...frame, marks, table, offChart, notes: <><p>Time in office is Civica’s count from the recorded start date to {formatChartDate(asOf)}.</p>{notes}</> } };
}

/** People the axis cannot hold, in words. An unknown start gets no mark that could look like a length. */
function OffAxis({ undated, upcoming }: { undated: readonly OfficeHolder[]; upcoming: readonly DatedHolder[] }) {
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
  const { dated, firstYear, figure } = tenureFigure(props);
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
              ...(precisions.has("day") ? [{ label: "day", color: CHART_AMOUNT, shape: "dot" as const }] : []),
              ...(precisions.has("month") ? [{ label: "month", color: CHART_AMOUNT, shape: "ring" as const }] : []),
              ...(precisions.has("year") ? [{ label: "year", color: CHART_INTERVAL, shape: "interval" as const }] : []),
            ]}
          />
        ) : undefined
      }
    >
      <RowPlot
        x={{ scale: x }}
        rowHeight={dated.some(({ portrait }) => portrait) ? 144 : 44}
        narrow="stack"
        valueTitle="In office since"
        rows={dated.map((person) => {
          const start = x.span(person.start);
          const color = person.selected ? CHART_SELECTED : CHART_AMOUNT;
          const until = Math.min(start.to, 100);
          const from = { day: start.from, month: (start.from + until) / 2, year: until }[start.precision];
          return {
            id: person.id,
            label: <Holder person={person} />,
            value: formatChartDate(person.start),
            selected: person.selected,
            marks: (
              <>
                <PlotBar x0={from} x1={100} thickness={8} color={color} />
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
    </ChartFigure>
  );
}

/** Who the row is about: with a portrait, a card; without one, two lines. */
function Holder({ person: { name, office, place, portrait, more } }: { person: OfficeHolder }) {
  const post = [office, place].filter(Boolean).join(", ");
  const words = (
    <>
      {portrait ? <strong>{name}</strong> : name}
      {post ? <span className="tenure-office">{post}</span> : null}
      {more ? <span className="tenure-more">{more}</span> : null}
    </>
  );
  return portrait ? <span className="tenure-person">{portrait}<span>{words}</span></span> : words;
}

/** Dot size for a pile as wide as one year of the axis, in pixels. */
const radiusFor = (width: number, years: number) => Math.max(1.5, Math.min(4, Math.floor(width / years - 1) / 2));
/** Between the names and the tallest pile. */
const CLEAR = 10;
const LINE = CHART_TEXT.line;

/**
 * Hundreds of officeholders at once: one dot each, piled up over the year they
 * took office. That year is all the drawing says, so a start known only to the
 * year stands as exactly as any other. The longest in office are named;
 * everyone else is one hover, tap or table row away.
 */
export function TenureOverview({ named = 8, ...props }: TenureProps & { /** How many of the longest to name. */ named?: number }) {
  const { dated, firstYear, figure } = tenureFigure(props);
  if (dated.length === 0) return <ChartFigure {...figure} absence={NOBODY} />;
  const lastYear = new Date(chartDateInterval(props.asOf).start).getUTCFullYear();
  const years = lastYear - firstYear + 1;
  const { piles, tallest } = pileByYear(dated);
  const middleOf = (year: number) => round2(((year - firstYear + 0.5) / years) * 100);
  const decades = Array.from({ length: years }, (_, i) => firstYear + i).filter((year) => year % (years > 30 ? 10 : 5) === 0);
  const chosen = dated.find(({ selected }) => selected);
  const longest = dated.slice(0, named);
  const pileOf = new Map(piles.map((pile) => [pile.id, pile]));

  const layout = (width: number) => {
    const r = radiusFor(width, years);
    const step = r * 2 + 1;
    const callout = (person: DatedHolder) => ({ key: person.id, at: middleOf((pileOf.get(person.id) as YearPile).year), label: shortName(person) });
    const { lines, labels } = placeCallouts(longest.map(callout), width, chosen && !longest.includes(chosen) ? callout(chosen) : undefined);
    const band = lines * LINE + CLEAR;
    const height = band + tallest * step;
    const units = (pixels: number) => round2((pixels / height) * 100);
    return {
      r,
      height,
      y: ({ row }: YearPile) => units(height - (row + 0.5) * step),
      names: labels.map((label) => ({ ...label, y: units(label.line * LINE + LINE / 2), head: units(label.line * LINE + 2) })),
    };
  };
  const [wide, narrow] = [layout(LAYOUT_WIDTH.wide), layout(LAYOUT_WIDTH.narrow)];
  const layers = [["wide roomy", wide], ["narrow", narrow]] as const;
  const calledOut = new Set(longest.map(({ id }) => id));
  return (
    <ChartFigure {...figure} startAt={chosen?.id}>
      <Plot
        height={wide.height}
        heightNarrow={narrow.height}
        x={{ scale: { ticks: decades.map((year) => ({ at: middleOf(year), label: String(year) })) }, title: "Year they took office" }}
        labels={layers.map(([name, { names }]) => (
          <span key={name} className="chart-layer" data-layouts={name}>
            {names.map(({ key, at, y, align, label }) => (
              <PlotLabel key={key} x={at} y={y} dx={align === "start" ? CALLOUT_GAP : -CALLOUT_GAP} align={align}>{key === chosen?.id ? <strong>{label}</strong> : label}</PlotLabel>
            ))}
          </span>
        ))}
      >
        {layers.map(([name, { names, y }]) => (
          <g key={name} className="chart-layer" data-layouts={name}>
            {names.map(({ key, at, head }) => (
              <line key={key} className="chart-pointer" x1={`${at}%`} x2={`${at}%`} y1={`${head}%`} y2={`${y(pileOf.get(key) as YearPile)}%`} />
            ))}
          </g>
        ))}
        {piles.map((pile) => {
          const mine = pile.id === chosen?.id;
          return (
            <PlotDot
              key={pile.id}
              x={middleOf(pile.year)}
              y={wide.y(pile)}
              yNarrow={narrow.y(pile)}
              r={wide.r + (mine ? 1.5 : 0)}
              rNarrow={narrow.r + (mine ? 1.5 : 0)}
              color={mine ? CHART_SELECTED : calledOut.has(pile.id) ? CHART_AMOUNT_STRONG : CHART_AMOUNT_SOFT}
              mark={pile.id}
              at={mine ? 1 : (pile.year - firstYear) / years}
            />
          );
        })}
      </Plot>
    </ChartFigure>
  );
}

/** "Paul Biya, Cameroon, 1982". A name that already has the country, as royal names often do, does not repeat it. */
const shortName = ({ name, place, start }: DatedHolder) => [withPlace(name, place), chartDateInterval(start).isoStart.slice(0, 4)].join(", ");
