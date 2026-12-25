import type { CSSProperties, ReactNode } from "react";

import { ChartFigure } from "@/components/charts";
import { formatChartValue, round2 } from "@/lib/charts";
import {
  layoutGovernment,
  listGovernment,
  verbFor,
  type GovernmentBody,
  type GovernmentList,
  type GovernmentPower,
  type MapChannel,
  type MapRow,
} from "./government";
import type { FigureText } from "./seat-figure";

export interface GovernmentMapProps extends FigureText {
  bodies: readonly GovernmentBody[];
  /** Only powers a source states. A body nobody fills and without an `origin` says so. */
  powers: readonly GovernmentPower[];
}

const phrase = (...words: (string | undefined)[]) => words.filter(Boolean).join(" ");

/**
 * Who elects, appoints and approves whom. Each body acts through one line that
 * branches to the bodies it helps to fill; the verb stands where it arrives.
 * In a narrow figure the same bodies form a column, tied by rails at the side.
 */
export function GovernmentMap({ bodies, powers, ...text }: GovernmentMapProps) {
  const layout = layoutGovernment(bodies, powers);
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const name = (id: string) => (byId.get(id) as GovernmentBody).name;
  const verb = (power: GovernmentPower) => verbFor(power.verb, byId.get(power.by)?.plural);
  const filled = new Set(powers.map(({ body }) => body));
  const box = (body: GovernmentBody) => <Body key={body.id} body={body} filled={filled.has(body.id)} />;
  const sentence = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}.`;
  return (
    <ChartFigure
      {...text}
      marks={bodies.map(({ id, name: title }) => {
        const acts = powers.filter(({ by }) => by === id).map((power) => sentence(phrase(verb(power), name(power.body), power.how)));
        const fillers = powers.filter(({ body }) => body === id).map(({ by }) => name(by));
        return { id, title, note: [...acts, ...(fillers.length > 0 ? [`Filled by: ${[...new Set(fillers)].join(", ")}.`] : [])].join(" ") };
      })}
      table={{
        columns: [{ label: "Who acts" }, { label: "What they do" }, { label: "Body" }],
        rows: [
          ...powers.map((power, i) => ({ id: `${i}`, cells: [name(power.by), phrase(verb(power), power.how), name(power.body)] })),
          ...bodies
            .filter(({ id, kind }) => kind !== "electorate" && !filled.has(id))
            .map(({ id, name: body, origin }) => ({ id, cells: ["Nobody on this map", origin ?? UNRECORDED, body] })),
        ],
      }}
    >
      <div className="govmap">
        <div className="govmap-map" aria-hidden="true">
          {layout.rows.map((row, r) => (
            <div key={r}>
              <Channel channel={layout.channels[r]} />
              <Row row={row} box={box} verb={verb} />
            </div>
          ))}
          <Channel channel={layout.channels[layout.rows.length]} />
        </div>
        <List list={listGovernment(layout)} name={name} box={box} verb={verb} />
      </div>
    </ChartFigure>
  );
}

const UNRECORDED = "How it is filled is not recorded";

function Body({ body: { id, name, kind, facts = [], chambers = [], origin }, filled }: { body: GovernmentBody; filled: boolean }) {
  const lines = filled || kind === "electorate" ? facts : [...facts, origin ?? UNRECORDED];
  return (
    <div className="govmap-body" data-kind={kind} data-mark={id}>
      <div className="govmap-body__name">{name}</div>
      {lines.map((line) => <div key={line} className="govmap-body__fact">{line}</div>)}
      {chambers.length > 0 ? (
        <div className="govmap-body__chambers">
          {chambers.map((chamber) => (
            <div key={chamber.name} style={{ flexGrow: chamber.seats }}>
              <b>{formatChartValue(chamber.seats)}</b>
              <span>{chamber.name}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface Words {
  box(body: GovernmentBody): ReactNode;
  verb(power: GovernmentPower): string;
}

const from = (x0: number, x1: number): CSSProperties => ({ marginLeft: `${x0}%`, width: `${round2(x1 - x0)}%` });

function Row({ row: { boxes, arrivals, passes }, box, verb }: { row: MapRow } & Words) {
  const passing = passes.map(({ by, x }) => <i key={by} className="govmap-pass" data-mark={by} style={{ marginLeft: `${x}%` }} />);
  return (
    <>
      {arrivals.length > 0 || passes.length > 0 ? (
        <div className="govmap-layer">
          {passing}
          {arrivals.map(({ power, x, right }) => (
            <div key={`${power.by} ${power.verb} ${power.body}`} className="govmap-arrival" data-mark={power.by} style={from(x, right)}>
              <b>{verb(power)}</b> {power.how}
            </div>
          ))}
        </div>
      ) : null}
      <div className="govmap-layer">
        {passing}
        {boxes.map(({ body, x0, x1 }) => (
          <div key={body.id} className="govmap-cell" style={from(x0, x1)}>{box(body)}</div>
        ))}
      </div>
    </>
  );
}

/** The lines between two rows. Each actor's lines cut a gap in the ones they cross. */
function Channel({ channel: { height, tracks, risers } }: { channel: MapChannel }) {
  if (height === 0) return null;
  const actors = [...new Set([...risers, ...tracks].map(({ by }) => by))];
  return (
    <div className="govmap-channel" style={{ height: `${height}px` }}>
      {actors.map((actor) => (
        <div key={actor} className="govmap-wire">
          {tracks.filter(({ by }) => by === actor).map(({ y, x0, x1 }) => (
            <i key="track" className="govmap-track" data-mark={actor} style={{ top: `${y}px`, left: `${x0}%`, width: `${round2(x1 - x0)}%` }} />
          ))}
          {risers.filter(({ by }) => by === actor).map((riser, i) => (
            <i key={i} className="govmap-riser" data-mark={actor} style={{ left: `${riser.x}%`, top: `${riser.from ?? 0}px`, bottom: riser.to === null ? 0 : `${height - riser.to}px` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function List({ list: { rows, rails, lanes }, name, box, verb }: { list: GovernmentList; name(id: string): string } & Words) {
  return (
    <ol className="govmap-list" style={{ "--govmap-lanes": lanes } as CSSProperties} aria-hidden="true">
      {rows.map((row, i) => (
        <li key={i} data-row={row.kind}>
          {rails.filter(({ first, last }) => i >= first && i <= last).map(({ by, lane, origin, first, last }) => {
            const meetsRow = i === origin || (row.kind === "arrival" && row.power.by === by);
            const mark = { "data-mark": by, style: { "--govmap-lane": lane } as CSSProperties };
            return (
              <span key={by}>
                {i > first ? <i className="govmap-rail govmap-rail--above" {...mark} /> : null}
                {i < last ? <i className="govmap-rail govmap-rail--below" {...mark} /> : null}
                {meetsRow ? <i className={i === origin ? "govmap-rail govmap-rail--out" : "govmap-rail govmap-rail--in"} {...mark} /> : null}
              </span>
            );
          })}
          {row.kind === "body" ? box(row.body) : (
            <div className="govmap-list__power" data-mark={row.power.by}>
              {name(row.power.by)} <b>{verb(row.power)}</b> {row.power.how}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
