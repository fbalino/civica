import type { CSSProperties } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { assignColors, CHART_CONTEXT, formatChartValue, partySlotsBeside } from "@/lib/charts";
import { bandShape, roundsLayout, type Round, type RoundSegment } from "./rounds";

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
export function ElectionRounds({ first, runoff, elected, notes, ...text }: ElectionRoundsProps) {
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
  const column = (segments: readonly RoundSegment[], side: "first" | "runoff") => (
    <>
      <div className="rounds__names" data-side={side} aria-hidden="true">
        {segments.map(({ id, name, short, share, labelAt }) => (
          <div key={id} className="rounds__name" data-mark={id} data-elected={side === "runoff" && id === elected ? "" : undefined} style={{ top: `${labelAt}px` }}>
            <b>{percent(share)}</b>
            {short ? <><span className="power-narrow">{short}</span><span className="power-wide">{name}</span></> : <span>{name}</span>}
          </div>
        ))}
        <svg className="rounds__leaders" width="12" height={layout.height} aria-hidden="true" focusable="false">
          {segments.map(({ id, y0, y1, labelAt }) => {
            const middle = ((y0 + y1) / 200) * layout.height;
            const [bar, name] = side === "first" ? [12, 0] : [0, 12];
            return <line key={id} x1={name} x2={bar} y1={labelAt} y2={Math.round(middle * 100) / 100} />;
          })}
        </svg>
      </div>
      <svg className="rounds__column" data-side={side} width="100%" height="100%" aria-hidden="true" focusable="false">
        {segments.map(({ id, y0, y1 }) => (
          <rect key={id} className="chart-bar chart-bar--fill" data-enter="rise" data-from={y1 === 100 ? undefined : "end"} style={{ "--at": side === "first" ? 0 : 0.8 } as CSSProperties} x="0" width="100%" y={`${y0}%`} height={`${Math.max(0, y1 - y0).toFixed(2)}%`} fill={colors.get(id)} data-mark={id} />
        ))}
      </svg>
    </>
  );
  return (
    <ChartFigure
      {...text}
      notes={
        <>
          <p>{BAND_NOTE}</p>
          {layout.unlisted.map(({ round, share }) => (
            <p key={round}>{round}: the source names no candidate for {percent(share)} of the vote. That part is left empty.</p>
          ))}
          {notes}
        </>
      }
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
        <div className="rounds__grid rounds__heads">
          {[first, runoff].map(({ name, date }) => (
            <div key={name}><b>{name}</b>{date ? <span>{date}</span> : null}</div>
          ))}
        </div>
        <div className="rounds__grid rounds__plot" style={{ height: `${layout.height}px` }}>
          {column(layout.first, "first")}
          <svg className="rounds__bands" viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false">
            {layout.bands.map((band) => <path key={band.id} className="chart-area rounds__band" style={{ "--at": 0.4 } as CSSProperties} d={bandShape(band)} fill={colors.get(band.id)} data-mark={band.id} />)}
          </svg>
          {column(layout.runoff, "runoff")}
          <div className="rounds__half" aria-hidden="true"><span>50%</span></div>
        </div>
      </div>
    </ChartFigure>
  );
}
