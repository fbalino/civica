import type { CSSProperties } from "react";

import { ChartFigure, Legend, type FigureText } from "@/components/charts";
import { assignColors, CHART_CONTEXT, formatChartValue, LAYOUTS, needsEdge, partySlotsBeside, round2 } from "@/lib/charts";
import { bandShape, roundsLayout, type NamePlace, type Round, type RoundSegment } from "./rounds";

export interface ElectionRoundsProps extends FigureText {
  first: Round;
  runoff: Round;
  /** Id of the person the source reports as elected. */
  elected?: string;
}

const percent = (share: number) => formatChartValue(share, { digits: 1, unit: "%" });
const BAND_NOTE = "The bands join the same candidate in both rounds. They do not show where other voters went.";

/**
 * A two-round election. Both rounds share one scale and one line at half the
 * vote; every candidate's share is printed at every width.
 */
export function ElectionRounds({ first, runoff, elected, notes, about, ...text }: ElectionRoundsProps) {
  const layout = roundsLayout(first, runoff);
  if ("problem" in layout) return <ChartFigure {...text} notes={notes} absence={{ status: "missing", reason: layout.problem }} />;

  const people = [...new Map([...layout.first, ...layout.runoff].map((row) => [row.id, row])).values()];
  const slots = assignColors(
    people.filter(({ color, remainder }) => !color && !remainder).sort((a, b) => b.share - a.share).map(({ id }) => id),
    { slots: partySlotsBeside(people.map(({ color }) => color)) },
  );
  const colors = new Map(people.map(({ id, color, remainder }) => [id, color ?? (remainder ? CHART_CONTEXT : slots.colorOf(id))]));
  const shareIn = (round: Round, id: string) => {
    const share = round.shares.find((row) => row.id === id)?.share;
    return share === undefined ? "not listed" : percent(share);
  };
  const seat = ({ at, align }: NamePlace): CSSProperties => (align === "start" ? { left: `${at}%` } : { right: `${round2(100 - at)}%` });
  const names = (segments: readonly RoundSegment[], side: "first" | "runoff") => (
    <div className="rounds__names" data-side={side} aria-hidden="true">
      {LAYOUTS.flatMap((layout) =>
        segments.map(({ id, name, short, share, names: { [layout]: place } }) =>
          place ? (
            <div key={`${layout} ${id}`} className="rounds__name chart-layer" data-layouts={layout} data-align={place.align} data-mark={id} data-elected={side === "runoff" && id === elected ? "" : undefined} style={seat(place)}>
              <span>{layout === "narrow" ? (short ?? name) : name}{side === "runoff" && id === elected ? ", elected" : ""}</span>
              <b>{percent(share)}</b>
            </div>
          ) : null,
        ),
      )}
    </div>
  );
  const bar = (segments: readonly RoundSegment[], side: "first" | "runoff") => (
    <svg className="rounds__bar" data-side={side} data-enter={side === "first" ? "sweep" : undefined} width="100%" height="100%" aria-hidden="true" focusable="false">
      {segments.map(({ id, x0, x1 }) => {
        const color = colors.get(id);
        const place = { x: `${x0}%`, width: `${round2(Math.max(0, x1 - x0))}%` };
        // The first round is uncovered as one bar; the runoff's shares grow from both ends and meet.
        const enters = side === "first" ? { "data-enter": "still" } : { "data-enter": "grow", "data-from": x1 === 100 ? "end" : undefined };
        return (
          <g key={id} data-mark={id}>
            <rect className="chart-bar chart-bar--fill" {...enters} data-edge={needsEdge(color) ? "" : undefined} style={{ "--at": 0.8, "--chart-mark": color } as CSSProperties} {...place} y="0" height="100%" fill={color} />
            {side === "runoff" && id === elected ? <rect className="rounds__won" data-enter="fade" style={{ "--at": 1 } as CSSProperties} {...place} y="100%" /> : null}
          </g>
        );
      })}
    </svg>
  );
  // A name without room over its part of the bar is listed instead, in the layout that lacks it.
  const unplaced = layout.first.map((row) => ({ ...row, missing: LAYOUTS.filter((layout) => !row.names[layout]) }));
  return (
    <ChartFigure
      {...text}
      notes={
        layout.unlisted.length > 0 || notes ? (
          <>
            {layout.unlisted.map(({ round, share }) => (
              <p key={round}>{round}: the source names no candidate for {percent(share)} of the vote. That part is left empty.</p>
            ))}
            {notes}
          </>
        ) : undefined
      }
      about={about ?? <p>{BAND_NOTE}</p>}
      dimOthers
      marks={people.map(({ id, name }) => ({
        id,
        title: name,
        rows: [
          { label: first.name, value: shareIn(first, id) },
          { label: runoff.name, value: shareIn(runoff, id) },
        ],
        note: id === elected ? "Elected" : undefined,
      }))}
      table={{
        columns: [{ label: "Candidate" }, { label: first.name, numeric: true }, { label: runoff.name, numeric: true }],
        rows: people.map(({ id, name }) => ({ id, cells: [id === elected ? `${name}, elected` : name, shareIn(first, id), shareIn(runoff, id)] })),
      }}
    >
      <div className="rounds">
        <div className="rounds__head"><b>{first.name}</b>{first.date ? `, ${first.date}` : null}</div>
        {names(layout.first, "first")}
        <div className="rounds__plot">
          {bar(layout.first, "first")}
          <svg className="rounds__bands" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false">
            {layout.bands.map((band) => <path key={band.id} className="chart-area rounds__band" style={{ "--at": 0.4 } as CSSProperties} d={bandShape(band)} fill={colors.get(band.id)} data-mark={band.id} />)}
          </svg>
          <div className="rounds__between"><b>{runoff.name}</b>{runoff.date ? `, ${runoff.date}` : null}</div>
          {bar(layout.runoff, "runoff")}
          <div className="rounds__half" aria-hidden="true"><span>Half the vote</span></div>
        </div>
        {names(layout.runoff, "runoff")}
        <Legend title={`Also in the ${first.name.toLowerCase()}`} items={unplaced.map(({ id, name, share, missing }) => ({ label: name, color: colors.get(id), value: percent(share), layouts: missing }))} />
      </div>
    </ChartFigure>
  );
}
