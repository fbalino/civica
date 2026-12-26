import type { CSSProperties } from "react";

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
  estimateTextWidth,
  fittingTicks,
  formatChartDate,
  LAYOUT_WIDTH,
  LAYOUTS,
  round2,
  timeScale,
  type Tick,
} from "@/lib/charts";
import { Disclosure } from "@/components/editorial/Disclosure";
import { CALLOUT_GAP, pileByYear, placeCallouts, sortHolders, timeInOffice, type DatedHolder, type OfficeHolder, type YearPile } from "./holders";

export interface TenureProps extends FigureText {
  people: readonly OfficeHolder[];
  /** The day the record was read, "2026-12-08". Lines end here, not at today's date. */
  asOf: string;
  /** "given" keeps the rows as passed: the two highest posts of one country, head of state first. */
  order?: "longest" | "given";
}

const NOBODY = { status: "missing", reason: "The record has no start date for anyone in this list." } as const;
/** The country after the name, unless the name says it: "Felipe VI of Spain". */
const withPlace = (name: string, place?: string) => (place === undefined || name.includes(place) ? name : `${name}, ${place}`);
/** The place is left out where the name or the office already says it. */
const describe = ({ name, office, place }: OfficeHolder) => [name, office, place && `${name} ${office}`.includes(place) ? undefined : place].filter(Boolean).join(", ");
/** More people than this without a date are folded under their number. */
const MOST_LISTED = 8;

function tenureFigure({ people, asOf, order, notes, ...frame }: TenureProps) {
  const { dated, undated, upcoming } = sortHolders(people, asOf, order);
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
  const firstYear = dated.length > 0 ? Math.min(...dated.map(({ start }) => new Date(chartDateInterval(start).start).getUTCFullYear())) : 0;
  const offChart = undated.length + upcoming.length > 0 ? <OffAxis undated={undated} upcoming={upcoming} /> : undefined;
  return { dated, firstYear, figure: { ...frame, marks, table, offChart, notes: <><p>Time in office is Civica’s count from the recorded start date to {formatChartDate(asOf)}.</p>{notes}</> } };
}

/** People the axis cannot hold, in words. An unknown start gets no mark that could look like a length. */
function OffAxis({ undated, upcoming }: { undated: readonly OfficeHolder[]; upcoming: readonly DatedHolder[] }) {
  const folded = undated.length > MOST_LISTED;
  const list = (
    <dl className="tenure-off">
      {undated.length > 0 && !folded ? (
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
  if (!folded) return list;
  return (
    <>
      <Disclosure look="line" summary={`${undated.length} more have no start date on record`}>
        <ul className="tenure-undated">{undated.map((person) => <li key={person.id}>{describe(person)}</li>)}</ul>
      </Disclosure>
      {upcoming.length > 0 ? list : null}
    </>
  );
}

/** At most five years, evenly spaced from the first: what a phone has room to name. */
function wholeYears(first: number, asOf: string): number[] {
  const years = Number(asOf.slice(0, 4)) - first + 1;
  const step = [1, 2, 5, 10, 20].find((each) => years / each <= 5) ?? 50;
  return Array.from({ length: Math.ceil(years / step) }, (_, i) => first + i * step);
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
  const cards = dated.some(({ portrait }) => portrait);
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
        rowHeight={cards ? 144 : 44}
        narrow={cards ? "card" : "stack"}
        narrowScale={cards ? timeScale({ domain: [firstYear, props.asOf], ticks: wholeYears(firstYear, props.asOf) }) : undefined}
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

const SMALLEST = 1.5;
/** How much larger a roomy plot is drawn, as `--tenure-grow` in time.css. */
const GROWTH = 1.6;
/** Two dots stand side by side in a pile where a year of the axis has room for them. */
const sideBySide = (width: number, years: number) => (width / years >= 2 * (SMALLEST * 2 + 1) ? 2 : 1);
/** Dot size for that many dots in the width of one year, in pixels. */
const radiusFor = (width: number, years: number, across: number) => Math.max(SMALLEST, Math.min(4, Math.floor(width / years / across - 1) / 2));
const LINE = CHART_TEXT.line;
/** Pixels a count of two digits needs. */
const COUNT_ROOM = 13;

/** Between two of the short labels, in pixels. */
const YEAR_GAP = 3;

/**
 * Every tenth year of the columns, or every fifth of a short run, and after the last of those the latest year, the year the
 * title counts from, and as many more as have room: 2010, 2020, ’22, ’24, ’26. Most officeholders arrived in these years, and a
 * reader must be able to tell them apart. Where the year the title counts from has no room beside the last round year, or not
 * even the latest has, the round year gives way.
 */
export function yearTicks(first: number, last: number, since?: number): Tick[] {
  const years = last - first + 1;
  const at = (year: number) => round2(((year - first + 0.5) / years) * 100);
  const every = years > 30 ? 10 : 5;
  const round = Array.from({ length: years }, (_, i) => first + i).filter((year) => year % every === 0);
  const short = (year: number) => `’${String(year).slice(2)}`;
  const shown = new Map<string, { year: number; label: string; layouts: (typeof LAYOUTS)[number][] }>();
  for (const layout of LAYOUTS) {
    const year = LAYOUT_WIDTH[layout] / years;
    const fits = (from: string, to: string, apart: number) => apart * year >= (estimateTextWidth(from) + estimateTextWidth(to)) / 2 + YEAR_GAP;
    let kept = fittingTicks(round.map((each) => ({ at: at(each), label: String(each) })), LAYOUT_WIDTH[layout]).map((i) => round[i]);
    const end = kept.at(-1);
    let recent: { year: number; label: string }[] = [];
    if (end === undefined || (end < last && !fits(String(end), short(last), last - end))) {
      kept = kept.filter((each) => fits(String(each), String(last), last - each));
      recent = [{ year: last, label: String(last) }];
    } else if (end < last) {
      const clear = (year: number, chosen: readonly number[]) => chosen.every((other) => fits(short(year), short(other), Math.abs(year - other)));
      const chosen = [last];
      if (since !== undefined && since > end && clear(since, chosen)) {
        chosen.push(since);
        if (!fits(String(end), short(since), since - end)) kept.pop();
      }
      const round = kept.at(-1) ?? first - 1;
      for (let each = last - 1; each > end; each -= 1) if (clear(each, chosen) && fits(String(round), short(each), each - round)) chosen.push(each);
      recent = chosen.map((each) => ({ year: each, label: short(each) }));
    }
    for (const each of [...kept.map((each) => ({ year: each, label: String(each) })), ...recent]) {
      const known = shown.get(each.label) ?? { ...each, layouts: [] };
      known.layouts.push(layout);
      shown.set(each.label, known);
    }
  }
  return [...shown.values()].sort((a, b) => a.year - b.year).map(({ year, label, layouts }) => ({ at: at(year), label, layouts, centred: label !== String(year) }));
}

/**
 * Hundreds of officeholders at once: one dot each, piled up over the year they
 * took office. That year is all the drawing says, so a start known only to the
 * year stands as exactly as any other. The longest in office are named;
 * everyone else is one hover, tap or table row away.
 */
export function TenureOverview({ named = 8, since, ...props }: TenureProps & {
  /** How many of the longest to name. */
  named?: number;
  /** The year the title counts from: those who arrived then or later are drawn stronger, with a count over each year. */
  since?: number;
}) {
  const { dated, firstYear, figure } = tenureFigure(props);
  if (dated.length === 0) return <ChartFigure {...figure} absence={NOBODY} />;
  const lastYear = new Date(chartDateInterval(props.asOf).start).getUTCFullYear();
  const years = lastYear - firstYear + 1;
  const { piles } = pileByYear(dated);
  const middleOf = (year: number) => round2(((year - firstYear + 0.5) / years) * 100);
  const chosen = dated.find(({ selected }) => selected);
  const longest = dated.slice(0, named);
  const pileOf = new Map(piles.map((pile) => [pile.id, pile]));
  const counted = since === undefined ? [] : [...Map.groupBy(piles.filter(({ year }) => year >= since), ({ year }) => year)].map(([year, { length }]) => ({ year, count: length }));

  const highest = Math.max(0, ...counted.map(({ count }) => count));
  const heights = Map.groupBy(piles, ({ year }) => year);
  const layout = (width: number, smaller?: { r: number; across: number; height: number }) => {
    const across = smaller?.across ?? sideBySide(width, years);
    const r = smaller?.r ?? radiusFor(width, years, across);
    const step = (r * 2 + 1) * (smaller ? GROWTH : 1);
    const topOf = (count: number) => Math.ceil(count / across) * step;
    // Where the piles stand closer than their counts are wide, only the tallest keeps its own.
    const counts = counted.filter(({ count }) => width / years >= COUNT_ROOM || count === highest);
    const stacks = [...heights].map(([year, { length }]) => ({ at: middleOf(year), top: topOf(length) + (counts.some((each) => each.year === year) ? LINE : 0) }));
    const callout = (person: DatedHolder) => ({ key: person.id, at: middleOf((pileOf.get(person.id) as YearPile).year), label: shortName(person) });
    const { top, labels } = placeCallouts(longest.map(callout), width, stacks, chosen && !longest.includes(chosen) ? callout(chosen) : undefined);
    const height = smaller ? smaller.height * GROWTH : Math.max(top, ...stacks.map((stack) => stack.top));
    // Two counts beside each other at one height need a wide figure. On a narrower one the highest keep theirs.
    const kept: number[] = [];
    for (const { year, count } of counts.toSorted((a, b) => b.count - a.count || b.year - a.year)) {
      const beside = counts.some((other) => kept.includes(other.year) && Math.abs(other.year - year) === 1 && Math.abs(topOf(other.count) - topOf(count)) < LINE);
      if (!beside) kept.push(year);
    }
    /** From pixels over the foot of the plot to its own units. */
    const units = (pixels: number) => round2(100 - (pixels / height) * 100);
    return {
      r,
      across,
      height,
      /** Over everything, where a larger plot needs fewer lines of names. */
      spare: Math.floor(height - Math.max(top, ...stacks.map((stack) => stack.top))),
      step: across === 2 ? step / 2 : 0,
      y: ({ row }: YearPile) => units((Math.floor(row / across) + 0.5) * step),
      counts: counts.map(({ year, count }) => ({ year, count, y: units(topOf(count) + LINE / 2), crowded: !kept.includes(year) })),
      names: labels.filter(({ bottom }) => bottom + LINE <= height).map((label) => ({ ...label, y: units(label.bottom + LINE / 2), head: units(label.bottom + LINE - 2) })),
    };
  };
  const [wide, narrow] = [layout(LAYOUT_WIDTH.wide), layout(LAYOUT_WIDTH.narrow)];
  // A roomy plot is the wide one drawn larger, with the words at their own size: the names come down to their dots.
  const roomy = layout(LAYOUT_WIDTH.roomy, wide);
  const layers = [["roomy", roomy], ["wide", wide], ["narrow", narrow]] as const;
  const calledOut = new Set(longest.map(({ id }) => id));
  const sideOf = ({ year, row }: YearPile) => (heights.get(year)!.length > 1 ? (row % 2 === 0 ? "left" : "right") : undefined);
  const dotOf = (dot: YearPile) => {
    const mine = dot.id === chosen?.id;
    return (
      <PlotDot
        key={dot.id}
        x={middleOf(dot.year)}
        y={wide.y(dot)}
        yNarrow={narrow.y(dot)}
        r={wide.r + (mine ? 1.5 : 0)}
        rNarrow={narrow.r + (mine ? 1.5 : 0)}
        color={mine ? CHART_SELECTED : (since === undefined ? calledOut.has(dot.id) : dot.year >= since) ? CHART_AMOUNT_STRONG : CHART_AMOUNT_SOFT}
        mark={dot.id}
        at={mine ? 1 : (dot.year - firstYear) / years}
      />
    );
  };
  const subject = chosen && pileOf.get(chosen.id);
  return (
    <ChartFigure
      {...figure}
      startAt={chosen?.id}
      legend={
        since === undefined ? undefined : (
          <Legend items={[{ label: `Took office in ${since} or later`, color: CHART_AMOUNT_STRONG, shape: "dot" }, { label: "Earlier", color: CHART_AMOUNT_SOFT, shape: "dot" }]} />
        )
      }
    >
      <div className="tenure-overview" style={{ "--tenure-r": `${wide.r}px`, "--tenure-step-wide": `${wide.step}px`, "--tenure-step-narrow": `${narrow.step}px`, "--tenure-spare": `${Math.max(0, roomy.spare)}px` } as CSSProperties}>
        <Plot
          height={wide.height}
          heightNarrow={narrow.height}
          x={{ scale: { ticks: yearTicks(firstYear, lastYear, since) }, title: "Year they took office" }}
          labels={layers.map(([name, { names, counts }]) => (
            <span key={name} className="chart-layer" data-layouts={name}>
              {counts.map(({ year, count, y, crowded }) => {
                const words = <PlotLabel key={year} x={middleOf(year)} y={y} align="center"><strong>{count}</strong></PlotLabel>;
                return crowded ? <span key={year} className="tenure-overview__crowded">{words}</span> : words;
              })}
              {names.map(({ key, at, y, align, label }) => (
                <PlotLabel key={key} x={at} y={y} dx={align === "start" ? CALLOUT_GAP : -CALLOUT_GAP} align={align}>{key === chosen?.id ? <strong>{label}</strong> : label}</PlotLabel>
              ))}
            </span>
          ))}
        >
          {layers.map(([name, { names, y }]) => (
            <g key={name} className="chart-layer" data-layouts={name}>
              {names.map(({ key, at, head }) => (
                <g key={key} className="tenure-overview__column" data-side={sideOf(pileOf.get(key) as YearPile)}>
                  <line className="chart-pointer" x1={`${at}%`} x2={`${at}%`} y1={`${head}%`} y2={`${y(pileOf.get(key) as YearPile)}%`} />
                </g>
              ))}
            </g>
          ))}
          {[...heights].map(([year, pile]) =>
            (["left", "right"] as const).map((side, half) => (
              <g key={`${year} ${side}`} className="tenure-overview__column" data-side={pile.length > 1 ? side : undefined}>
                {pile.filter(({ id, row }) => row % 2 === half && id !== chosen?.id).map(dotOf)}
              </g>
            )),
          )}
          {/* Over its neighbours. */}
          {subject ? <g className="tenure-overview__column tenure-overview__subject" data-side={sideOf(subject)}>{dotOf(subject)}</g> : null}
        </Plot>
      </div>
    </ChartFigure>
  );
}

/** "Paul Biya, Cameroon, 1982". A name that already has the country, as royal names often do, does not repeat it. */
const shortName = ({ name, place, start }: DatedHolder) => [withPlace(name, place), chartDateInterval(start).isoStart.slice(0, 4)].join(", ");
