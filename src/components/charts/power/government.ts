import { round2 } from "@/lib/charts";

export interface GovernmentBody {
  id: string;
  name: string;
  kind: "electorate" | "head_of_state" | "executive" | "legislature" | "judiciary" | "other";
  /** Several bodies under one name: "State parliaments elect". */
  plural?: boolean;
  /** Short facts from the source, one per line: who holds it, size, term. */
  facts?: readonly string[];
  /** Chambers of a legislature, drawn in proportion to their seats. */
  chambers?: readonly { name: string; seats: number }[];
  /** How the body is filled when nobody on the map does it, such as "Hereditary". */
  origin?: string;
}

/** One sourced power: `by` does `verb` to `body`. */
export interface GovernmentPower {
  by: string;
  verb: "elects" | "selects" | "nominates" | "appoints" | "approves" | "confirms" | "advises on";
  body: string;
  /** The rest of the sentence: "on one ballot, with a runoff if no majority". */
  how?: string;
}

/** The verb as it follows the body that acts: "advises on", or "advise on" for several. */
export const verbFor = (verb: GovernmentPower["verb"], plural = false) => (plural ? verb.replace(/s(?= |$)/, "") : verb);

/** Whether a power has a part in who sits in the body. Advice alone does not fill it. */
export const fills = ({ verb }: GovernmentPower) => verb !== "advises on";

/** A vertical line in a band of the map. `from` and `to` are pixels from the top of a channel; null is its far edge. */
export interface MapRiser {
  by: string;
  x: number;
  from: number | null;
  to: number | null;
}

export interface MapChannel {
  height: number;
  /** One horizontal line per body that acts through this channel. */
  tracks: { by: string; y: number; x0: number; x1: number }[];
  risers: MapRiser[];
}

export interface MapArrival {
  power: GovernmentPower;
  /** The line, and the room its words have to the right of it, in plot units. */
  x: number;
  right: number;
}

export interface MapRow {
  boxes: { body: GovernmentBody; x0: number; x1: number }[];
  /** Powers that end in this row, printed over the box they fill. */
  arrivals: MapArrival[];
  /** Lines on their way past this row, between its boxes. */
  passes: { by: string; x: number }[];
}

export interface GovernmentMapLayout {
  rows: MapRow[];
  /** `channels[r]` is the space above row r; the last one is below the last row. */
  channels: MapChannel[];
}

/** Columns of boxes, and fewer where three or more powers need room for their words over one box. */
const COLUMNS = { usual: 3, wordy: 2 } as const;
const BOX_GAP = 5;
/** A map of one column does not stretch its boxes over the whole width. */
const BOX_MAX = 60;
const TRACK = 14;
/** Lines closer than this would read as one. */
const APART = 1.6;
/** Left to right, for bodies that no other body on the map places. */
const ORDER: readonly GovernmentBody["kind"][] = ["electorate", "head_of_state", "executive", "other", "judiciary", "legislature"];

/**
 * Lays the bodies out in rows, each below the ones that fill it, with the
 * electorate on top and the bodies without a line at the foot. All rows share the same columns, so the boxes line up. Every body acts through one line that leaves its lower
 * edge and branches to the bodies it helps to fill. Lines run only between
 * rows and between boxes, so they never cross one, and the words stand where a
 * line arrives. Powers may run back up or loop.
 *
 * x is in plot units. Heights are left to the page: only the channels, which
 * hold no text, have a height in pixels.
 */
export function layoutGovernment(bodies: readonly GovernmentBody[], powers: readonly GovernmentPower[]): GovernmentMapLayout {
  const byId = new Map(bodies.map((body) => [body.id, body]));
  for (const { by, body } of powers) {
    if (!byId.has(by) || !byId.has(body)) throw new RangeError(`A power names a body that is not on the map: ${by} to ${body}`);
  }
  const grid = rowsOf(bodies, powers);
  const rowOf = new Map(grid.flatMap((row, r) => row.map(({ id }) => [id, r] as const)));
  const at = (id: string) => rowOf.get(id) as number;
  const travels = powers.filter(({ by, body }) => at(body) !== at(by) + 1);

  const boxes = placeBoxes(grid, powers, travels.length > 0 ? 3 : 0);
  const boxOf = new Map(boxes.flat().map((box) => [box.body.id, box]));
  const centre = (id: string) => {
    const box = boxOf.get(id) as MapRow["boxes"][number];
    return (box.x0 + box.x1) / 2;
  };

  const rows: MapRow[] = boxes.map((row) => ({
    boxes: row,
    arrivals: row.flatMap(({ body, x0, x1 }) => {
      const inbound = powers.filter((power) => power.body === body.id).sort((a, b) => centre(a.by) - centre(b.by) || at(a.by) - at(b.by));
      const slot = (x1 - x0) / Math.max(1, inbound.length);
      return inbound.map((power, i) => ({ power, x: round2(x0 + slot * i + 1.5), right: round2(x0 + slot * (i + 1)) }));
    }),
    passes: [],
  }));
  const channels: MapChannel[] = Array.from({ length: rows.length + 1 }, () => ({ height: 0, tracks: [], risers: [] }));
  const portOf = (power: GovernmentPower) => (rows[at(power.body)].arrivals.find((arrival) => arrival.power === power) as MapArrival).x;

  /** Per channel and body: the x of every line that must meet that body's track. */
  const meets = channels.map(() => new Map<string, { up: number[]; down: number[] }>());
  const meet = (channel: number, by: string) => {
    const known = meets[channel].get(by) ?? { up: [], down: [] };
    meets[channel].set(by, known);
    return known;
  };
  for (const { id } of grid.flat()) {
    const own = powers.filter(({ by }) => by === id);
    if (own.length === 0) continue;
    const exit = at(id) + 1;
    const box = boxOf.get(id) as MapRow["boxes"][number];
    const direct = own.filter(({ body }) => at(body) === exit).map(portOf);
    const isElectorate = byId.get(id)?.kind === "electorate";
    const below = rows[exit]?.arrivals.filter(({ power }) => power.by !== id).map(({ x }) => x) ?? [];
    const free = (x: number) => below.every((other) => Math.abs(other - x) >= APART);
    const inside = direct.filter((x) => x >= box.x0 + 1 && x <= box.x1 - 1);
    // The electorate spans the map, so each of its lines simply drops.
    const exits = isElectorate ? direct : [inside.find(free) ?? nudge(round2((box.x0 + box.x1) / 2), free)];
    meet(exit, id).up.push(...exits);
    meet(exit, id).down.push(...direct);

    for (const target of [...new Set(own.map(({ body }) => at(body)))].filter((row) => row !== exit)) {
      const ports = own.filter(({ body }) => at(body) === target).map(portOf);
      const [top, bottom] = target > exit ? [exit, target - 1] : [target, exit - 1];
      const crossed = rows.slice(top, bottom + 1);
      const x = gutter(crossed, ports[0]);
      for (const row of crossed) row.passes.push({ by: id, x });
      for (let channel = top + 1; channel <= bottom; channel += 1) channels[channel].risers.push({ by: id, x, from: 0, to: null });
      meet(exit, id)[target > exit ? "down" : "up"].push(x);
      if (isElectorate) meet(exit, id).up.push(x);
      if (target > exit) {
        meet(target, id).up.push(x);
        meet(target, id).down.push(...ports);
      } else {
        // Going up: the line reaches the channel above the target from below.
        meet(target, id).down.push(x, ...ports);
      }
    }
  }

  meets.forEach((bodiesHere, c) => {
    const channel = channels[c];
    let y = TRACK;
    for (const [by, { up, down }] of bodiesHere) {
      const xs = [...up, ...down];
      const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
      if (xs.every((x) => up.includes(x) && down.includes(x))) {
        for (const x of new Set(xs)) channel.risers.push({ by, x, from: 0, to: null });
        continue;
      }
      channel.tracks.push({ by, y, x0, x1 });
      for (const x of new Set(up)) channel.risers.push({ by, x, from: 0, to: y });
      for (const x of new Set(down)) channel.risers.push({ by, x, from: y, to: null });
      y += TRACK;
    }
    channel.height = channel.tracks.length > 0 ? y : channel.risers.length > 0 ? TRACK : 0;
  });
  return { rows, channels };
}

/** Rows by the longest chain of powers above a body. Powers that close a loop do not push anything down. */
function rowsOf(bodies: readonly GovernmentBody[], powers: readonly GovernmentPower[]): GovernmentBody[][] {
  const rank = new Map<string, number>();
  const open = new Set<string>();
  const kindOf = new Map(bodies.map(({ id, kind }) => [id, kind]));
  const visit = (id: string): number => {
    const known = rank.get(id);
    if (known !== undefined) return known;
    if (kindOf.get(id) === "electorate") {
      rank.set(id, 0);
      return 0;
    }
    open.add(id);
    const above = powers.filter(({ body, by }) => body === id && by !== id && !open.has(by)).map(({ by }) => visit(by) + 1);
    open.delete(id);
    const value = Math.max(1, ...above);
    rank.set(id, value);
    return value;
  };
  for (const { id } of bodies) visit(id);
  // A place in the map reads as rank, so a body no line reaches or leaves stands at the foot. A head of state keeps the first row.
  const last = Math.max(...rank.values());
  for (const { id, kind } of bodies) {
    if (kind !== "electorate" && kind !== "head_of_state" && !powers.some(({ by, body }) => by === id || body === id)) rank.set(id, last);
  }
  const levels = [...new Set(rank.values())].sort((a, b) => a - b);
  const perRow = bodies.some(({ id }) => powers.filter(({ body }) => body === id).length > 2) ? COLUMNS.wordy : COLUMNS.usual;
  return levels.flatMap((level) => {
    const row = bodies.filter(({ id }) => rank.get(id) === level);
    return Array.from({ length: Math.ceil(row.length / perRow) }, (_, i) => row.slice(i * perRow, (i + 1) * perRow));
  });
}

/** Each box in the free column nearest to the middle of the bodies that fill it. */
function placeBoxes(grid: readonly GovernmentBody[][], powers: readonly GovernmentPower[], margin: number): MapRow["boxes"][] {
  const isElectorateRow = (row: readonly GovernmentBody[]) => row.length === 1 && row[0].kind === "electorate";
  const columns = Math.max(1, ...grid.filter((row) => !isElectorateRow(row)).map((row) => row.length));
  const width = Math.min(BOX_MAX, (100 - 2 * margin - BOX_GAP * (columns - 1)) / columns);
  const first = 50 - ((columns - 1) * (width + BOX_GAP)) / 2;
  const middles = Array.from({ length: columns }, (_, i) => first + i * (width + BOX_GAP));
  const centres = new Map<string, number>();
  const kindOf = new Map(grid.flat().map(({ id, kind }) => [id, kind]));
  return grid.map((row) => {
    if (isElectorateRow(row)) {
      centres.set(row[0].id, 50);
      return [{ body: row[0], x0: 0, x1: 100 }];
    }
    const free = [...row].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const wanted = row.map((body) => {
      const above = powers
        .filter(({ by, body: filled }) => filled === body.id && centres.has(by) && kindOf.get(by) !== "electorate")
        .map(({ by }) => centres.get(by) as number);
      if (above.length > 0) return above.reduce((sum, x) => sum + x, 0) / above.length;
      return row.length === 1 ? 50 : (free.indexOf(body) / (row.length - 1)) * 100;
    });
    const off = (order: readonly number[]) => order.reduce((sum, column, i) => sum + Math.abs(middles[column] - wanted[i]), 0);
    /** How far a row leans to one side. Settles which of two places as good keeps the map balanced. */
    const lean = (order: readonly number[]) => Math.abs(order.reduce((sum, column) => sum + middles[column] - 50, 0));
    const chosen = placements(row.length, columns).reduce((best, next) => {
      const gain = off(best) - off(next);
      return gain > 1 || (gain > -1 && lean(next) < lean(best) - 1) ? next : best;
    });
    return row
      .map((body, i) => {
        const centre = middles[chosen[i]];
        centres.set(body.id, centre);
        return { body, x0: round2(centre - width / 2), x1: round2(centre + width / 2) };
      })
      .sort((a, b) => a.x0 - b.x0);
  });
}

/** Every way to give `count` things a column of their own. */
function placements(count: number, columns: number): number[][] {
  if (count === 0) return [[]];
  return placements(count - 1, columns).flatMap((taken) =>
    Array.from({ length: columns }, (_, column) => column).filter((column) => !taken.includes(column)).map((column) => [...taken, column]),
  );
}

const nudge = (x: number, free: (x: number) => boolean) => {
  for (let step = 0; step < 10; step += 1) {
    for (const side of [1, -1]) {
      const moved = round2(x + side * step * APART);
      if (free(moved)) return moved;
    }
  }
  return x;
};

/** The free line nearest to `near` that passes every row between its boxes. */
function gutter(rows: readonly MapRow[], near: number): number {
  const clear = (x: number) =>
    rows.every(
      ({ boxes, passes }) =>
        boxes.every(({ x0, x1 }) => x <= x0 - 0.8 || x >= x1 + 0.8) && passes.every((pass) => Math.abs(pass.x - x) >= APART),
    );
  const candidates = [near, ...Array.from({ length: 199 }, (_, i) => (i + 1) / 2)].filter(clear);
  if (candidates.length === 0) throw new RangeError("No room for a line between the bodies");
  return candidates.reduce((best, x) => (Math.abs(x - near) < Math.abs(best - near) ? x : best));
}

/** One line of the list a phone shows: a power arriving, or the body it fills. */
export type RailRow =
  | { kind: "arrival"; power: GovernmentPower }
  | { kind: "body"; body: GovernmentBody };

export interface Rail {
  by: string;
  /** 0 is nearest the text. */
  lane: number;
  /** Row where the body acts, and the rows its line reaches. */
  origin: number;
  first: number;
  last: number;
}

export interface GovernmentList {
  rows: RailRow[];
  rails: Rail[];
  lanes: number;
}

/** The same map as one column: every body under the powers that fill it, tied to the actors by rails at the side. */
export function listGovernment(layout: GovernmentMapLayout): GovernmentList {
  const rows: RailRow[] = layout.rows.flatMap(({ boxes, arrivals }) =>
    boxes.flatMap(({ body }): RailRow[] => [
      ...arrivals.filter(({ power }) => power.body === body.id).map(({ power }) => ({ kind: "arrival" as const, power })),
      { kind: "body", body },
    ]),
  );
  const rails: Rail[] = [];
  rows.forEach((row, origin) => {
    if (row.kind !== "body") return;
    const { id } = row.body;
    const reached = rows.flatMap((other, i) => (other.kind === "arrival" && other.power.by === id ? [i] : []));
    if (reached.length === 0) return;
    const [first, last] = [Math.min(origin, ...reached), Math.max(origin, ...reached)];
    let lane = 0;
    while (rails.some((rail) => rail.lane === lane && rail.first <= last && first <= rail.last)) lane += 1;
    rails.push({ by: id, lane, origin, first, last });
  });
  return { rows, rails, lanes: Math.max(0, ...rails.map(({ lane }) => lane + 1)) };
}
