import type { CSSProperties, ReactNode } from "react";

import { ChartFigure, type FigureText } from "@/components/charts";
import { formatChartValue, joinWords, round2 } from "@/lib/charts";
import {
  fills,
  layoutGovernment,
  listGovernment,
  verbFor,
  type GovernmentBody,
  type GovernmentList,
  type GovernmentPower,
  type MapChannel,
  type MapRow,
} from "./government";

export interface GovernmentMapProps extends FigureText {
  bodies: readonly GovernmentBody[];
  /** Only powers a source states. A body nobody fills and without an `origin` says so. */
  powers: readonly GovernmentPower[];
}

const phrase = (...words: (string | undefined)[]) => words.filter(Boolean).join(" ");

/**
 * Who elects, appoints and approves whom. The lines draw from the voters
 * outward. Each body acts through one line that
 * branches to the bodies it helps to fill; the verb stands where it arrives.
 * In a narrow figure the same bodies form a column, tied by rails at the side.
 */
export function GovernmentMap({ bodies, powers, ...text }: GovernmentMapProps) {
  const layout = layoutGovernment(bodies, powers);
  const byId = new Map(bodies.map((body) => [body.id, body]));
  const name = (id: string) => (byId.get(id) as GovernmentBody).name;
  const verb = (power: GovernmentPower) => verbFor(power.verb, byId.get(power.by)?.plural);
  const filled = new Set(powers.filter(fills).map(({ body }) => body));
  const box = (body: GovernmentBody) => <Body key={body.id} body={body} filled={filled.has(body.id)} />;
  const acting = (id: string, part: (power: GovernmentPower) => boolean) => powers.filter((power) => power.body === id && part(power));
  const advises = (power: GovernmentPower) => !fills(power);
  /** Everything the drawing shows about a body, since the drawing itself is hidden from screen readers. */
  const about = ({ facts = [], chambers = [] }: GovernmentBody) => [...facts, ...chambers.map(({ name: chamber, seats }) => `${chamber}: ${formatChartValue(seats)} seats`)];
  const howFilled = (body: GovernmentBody) => {
    const fillers = acting(body.id, fills);
    if (fillers.length > 0) return fillers.map((power) => phrase(name(power.by), verb(power), power.how)).join("; ");
    return body.kind === "electorate" ? "The voters" : (body.origin ?? UNRECORDED);
  };
  const advisers = (id: string) => [...new Set(acting(id, advises).map(({ by }) => name(by)))];
  const advised = powers.some(advises);
  return (
    <ChartFigure
      {...text}
      marks={bodies.map((body) => {
        const acts = powers.filter(({ by }) => by === body.id).map((power) => {
          const words = phrase(verb(power), name(power.body), power.how && `(${power.how})`);
          return `${words[0].toUpperCase()}${words.slice(1)}`;
        });
        const fillers = [...new Set(acting(body.id, fills).map(({ by }) => name(by)))];
        const counsel = advisers(body.id);
        const lines = [
          ...about(body),
          ...acts,
          ...(fillers.length > 0 ? [`Filled by ${joinWords(fillers)}`] : []),
          ...(counsel.length > 0 ? [`Advised by ${joinWords(counsel)}`] : []),
        ];
        return { id: body.id, title: body.name, note: lines.length > 0 ? `${lines.join(". ")}.` : undefined };
      })}
      table={{
        columns: [{ label: "Body" }, { label: "Who fills it, and how" }, ...(advised ? [{ label: "Who advises it" }] : []), { label: "About it" }],
        rows: bodies.map((body) => ({
          id: body.id,
          cells: [body.name, howFilled(body), ...(advised ? [advisers(body.id).join(", ")] : []), about(body).join("; ")],
        })),
      }}
    >
      <div className="govmap">
        <div className="govmap-map" aria-hidden="true">
          {layout.rows.map((row, r) => (
            <div key={r}>
              <Channel channel={layout.channels[r]} at={r / layout.rows.length} />
              <Row row={row} at={r / layout.rows.length} box={box} verb={verb} />
            </div>
          ))}
          <Channel channel={layout.channels[layout.rows.length]} at={1} />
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

function Row({ row: { boxes, arrivals, passes }, at, box, verb }: { row: MapRow; at: number } & Words) {
  const order = { "--at": round2(at) } as CSSProperties;
  const passing = passes.map(({ by, x }) => <i key={by} className="govmap-pass" data-mark={by} data-enter="fade" style={{ marginLeft: `${x}%`, ...order }} />);
  return (
    <>
      {arrivals.length > 0 || passes.length > 0 ? (
        <div className="govmap-layer">
          {passing}
          {arrivals.map(({ power, x, right }) => (
            <div key={`${power.by} ${power.verb} ${power.body}`} className="govmap-arrival" data-mark={power.by} style={{ ...from(x, right), ...order }}>
              <i className="govmap-arrow" data-enter="rise" data-from="end" />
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
function Channel({ channel: { height, tracks, risers }, at }: { channel: MapChannel; at: number }) {
  if (height === 0) return null;
  const actors = [...new Set([...risers, ...tracks].map(({ by }) => by))];
  return (
    <div className="govmap-channel" style={{ height: `${height}px`, "--at": round2(at) } as CSSProperties}>
      {actors.map((actor) => (
        <div key={actor} className="govmap-wire">
          {tracks.filter(({ by }) => by === actor).map(({ y, x0, x1 }) => (
            <i key="track" className="govmap-track" data-mark={actor} data-enter="fade" style={{ top: `${y}px`, left: `${x0}%`, width: `${round2(x1 - x0)}%` }} />
          ))}
          {risers.filter(({ by }) => by === actor).map((riser, i) => (
            <i key={i} className="govmap-riser" data-mark={actor} data-enter="rise" data-from="end" style={{ left: `${riser.x}%`, top: `${riser.from ?? 0}px`, bottom: riser.to === null ? 0 : `${height - riser.to}px` }} />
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
        <li key={i} data-row={row.kind} style={{ "--at": round2(i / rows.length) } as CSSProperties}>
          {rails.filter(({ first, last }) => i >= first && i <= last).map(({ by, lane, origin, first, last }) => {
            const meetsRow = i === origin || (row.kind === "arrival" && row.power.by === by);
            const mark = { "data-mark": by, style: { "--govmap-lane": lane } as CSSProperties };
            return (
              <span key={by}>
                {i > first ? <i className="govmap-rail govmap-rail--above" {...mark} data-enter="fade" /> : null}
                {i < last ? <i className="govmap-rail govmap-rail--below" {...mark} data-enter="fade" /> : null}
                {meetsRow ? <i className={i === origin ? "govmap-rail govmap-rail--out" : "govmap-rail govmap-rail--in"} {...mark} data-enter="fade" /> : null}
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
