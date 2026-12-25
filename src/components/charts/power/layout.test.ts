import assert from "node:assert/strict";
import { test } from "node:test";

import { toHex } from "@/lib/charts/palette-audit";
import validation from "@/lib/charts/palette-validation.json";
import { chamberColors, readChamber, UNATTRIBUTED_ID, type Chamber } from "./chamber";
import { DISTRICTS, highestAverages, majorityCount, mixedCount, PARTIES, SEATS, seatsUnder, total, VOTES, type ElectoralRule } from "./electoral";
import { layoutGovernment, listGovernment, type GovernmentBody, type GovernmentMapLayout, type GovernmentPower } from "./government";
import { estimateTextWidth, LAYOUT_WIDTH } from "@/lib/charts";
import { roundsLayout, type Round, type RoundsLayout } from "./rounds";
import { planChambers, seating } from "./seating";

/* ── Chambers ──────────────────────────────────────────────────────── */

const party = (id: string, seats: number, rest = {}) => ({ id, name: `Party ${id}`, short: id, seats, ...rest });
const chamber = (seats: number, parties: Chamber["parties"], rest = {}): Chamber => ({ id: "x", name: "House", total: seats, parties, ...rest });

test("a chamber reads from its largest party to the seats nobody is reported for", () => {
  const reading = readChamber(chamber(99, [party("other", 40, { remainder: true }), party("b", 20), party("a", 30)]));
  assert.deepEqual(reading.blocs.map(({ id, seats }) => [id, seats]), [["a", 30], ["b", 20], ["other", 40], [UNATTRIBUTED_ID, 9]]);
  assert.equal(reading.needed, 50);
  assert.equal(reading.held, 30, "a remainder is several parties, so it can never lead");
});

test("party rows beyond the size of the chamber are refused, not scaled down", () => {
  // Austria's Federal Council arrived with 7,701 historical memberships for 60 seats.
  const reading = readChamber(chamber(60, [party("a", 7000), party("b", 701)]));
  assert.deepEqual(reading.blocs, []);
  assert.equal(reading.held, null);
  assert.match(reading.problem ?? "", /7,701 party seats for a chamber of 60/);
});

test("withheld and missing parties leave a chamber without blocs and with a reason", () => {
  assert.equal(readChamber(chamber(10, [party("a", 5)], { withheld: "Terms under review." })).problem, "Terms under review.");
  assert.match(readChamber(chamber(10, [])).problem ?? "", /reports no parties/);
  assert.throws(() => readChamber(chamber(0, [])), RangeError);
});

test("a palette colour never doubles for a sourced one that looks like it", () => {
  // A source writes the palette's own first blue as a hex value: another string, the same colour.
  const blue = validation.runs.find(({ set, theme }) => set === "party" && theme === "light")?.colors[0];
  const color = chamberColors([chamber(100, [party("a", 40, { color: blue }), party("b", 35), party("c", 25)])]);
  assert.deepEqual([color("b"), color("c")], ["var(--party-2)", "var(--party-3)"]);
  const plain = chamberColors([chamber(100, [party("a", 40, { color: toHex([0.3, 0.3, 0.3]) }), party("b", 60)])]);
  assert.equal(plain("b"), "var(--party-1)", "a grey takes no slot away");
});

test("a party keeps its colour in both chambers and nobody borrows a sourced one", () => {
  const color = chamberColors([
    chamber(100, [party("a", 60), party("b", 40, { color: "var(--party-1)" })]),
    chamber(50, [party("c", 30), party("a", 20)]),
  ]);
  assert.equal(color("b"), "var(--party-1)");
  assert.equal(new Set([color("a"), color("b"), color("c")]).size, 3);
});

for (const form of ["hemicycle", "grid"] as const) {
  test(`every ${form} has all its seats, inside the drawing and clear of each other`, () => {
    for (const count of [1, 2, 7, 31, 99, 150, 630]) {
      const plan = seating(count, form);
      assert.equal(plan.seats.length, count);
      for (const { x, y } of plan.seats) assert.ok(x >= 0.49 && x <= plan.width - 0.49 && y >= 0 && y <= plan.height, `${count}: ${x} ${y}`);
      for (let i = 0; i < count; i += 1) {
        for (let k = i + 1; k < count; k += 1) {
          const gap = Math.hypot(plan.seats[i].x - plan.seats[k].x, plan.seats[i].y - plan.seats[k].y);
          assert.ok(gap > 0.85, `${count}: seats ${i} and ${k} are ${gap} apart`);
        }
      }
    }
  });
}

test("the majority line of a grid follows the last seat a majority needs", () => {
  /** Seats left of the line: a line that steps passes one column further right above the step. */
  const before = (total: number) => {
    const { majority, seats } = seating(total, "grid");
    const [, x, , step, left] = /^M(\d+) -?[\d.]+V(\d+)(?:H(\d+)V\d+)?$/.exec(majority?.d.replace(/V(\d+)/, "V$1") ?? "")?.map(Number).toSpliced(2, 0, 0) ?? [];
    return seats.filter((seat) => (Number.isNaN(left) || seat.y < step ? seat.x < x : seat.x < left)).length;
  };
  assert.deepEqual([8, 31, 99, 100, 2].map(before), [5, 16, 50, 51, 2]);
  assert.equal(seating(1, "grid").majority, null);
});

const blocs = (seats: number[]) => readChamber(chamber(seats.reduce((a, b) => a + b, 0), seats.map((n, i) => party(`P${i}`, n)))).blocs;

test("the largest parties are always named beside their seats", () => {
  for (const seats of [[48, 29, 17, 5], [164, 152, 120, 85, 64, 44, 1], [16, 9, 6], [60, 1, 1, 1]]) {
    const [plan] = planChambers([{ total: seats.reduce((a, b) => a + b, 0), blocs: blocs(seats), majorityText: "164 held, 316 needed" }], "hemicycle");
    for (const layout of [plan.narrow, plan.wide]) {
      const named = layout.labels.map(({ id }) => id);
      assert.ok(named.includes("P0"), `${seats}: the largest party has no name`);
      if (seats[1] > 5) assert.ok(named.includes("P1"), `${seats}: the second party has no name`);
      for (const { x, y } of layout.labels) assert.ok(Number.isFinite(x) && y <= plan.plan.height + 1, "a name never falls below the seats");
    }
  }
});

test("a total stands inside an arc only where it clears the seats, whatever the chamber beside it", () => {
  const plan = (seats: number[]) => planChambers(seats.map((total) => ({ total, blocs: blocs([total]), majorityText: "" })), "hemicycle").map(({ totalInside }) => totalInside);
  assert.deepEqual(plan([630])[0], { narrow: true, wide: true });
  // 69 seats drawn at the size of 630 leave no room for a number.
  assert.deepEqual(plan([630, 69])[1], { narrow: false, wide: false });
  assert.equal(plan([25])[0].narrow, false);
});

test("a phone prints no number without a name beside it", () => {
  const [plan] = planChambers([{ total: 100, blocs: readChamber(chamber(100, [party("a", 60, { short: undefined, name: "A party with a long name" }), party("b", 40, { short: "BB" })])).blocs, majorityText: "" }], "hemicycle");
  assert.deepEqual(plan.narrow.labels.map(({ text }) => text), ["BB 40"]);
});

/* ── Rounds ────────────────────────────────────────────────────────── */

const round = (name: string, shares: Record<string, number>): Round => ({ name, shares: Object.entries(shares).map(([id, share]) => ({ id, name: id, share })) });
const drawn = (layout: ReturnType<typeof roundsLayout>): RoundsLayout => {
  assert.ok(!("problem" in layout));
  return layout as RoundsLayout;
};

test("finalists grow from opposite ends, with everyone else between them", () => {
  const { first, runoff, bands } = drawn(roundsLayout(round("First round", { talvi: 12.8, lacalle: 29.7, martinez: 40.7, others: 16.8 }), round("Runoff", { lacalle: 50.6, martinez: 49.4 })));
  assert.deepEqual(first.map(({ id }) => id), ["martinez", "others", "talvi", "lacalle"]);
  assert.equal(first[0].x0, 0);
  assert.equal(first[3].x1, 100);
  assert.deepEqual(runoff.map(({ id }) => id), ["martinez", "lacalle"]);
  assert.ok(runoff[1].x0 < 50, "the winner is the one across the middle");
  assert.deepEqual(bands.map(({ id }) => id), ["martinez", "lacalle"]);
});

test("the finalists are always named, and names between them never touch", () => {
  const many = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`Candidate number ${i}`, i === 0 ? 48 : 4]));
  const { first } = drawn(roundsLayout(round("First round", many), round("Runoff", { "Candidate number 0": 55, "Candidate number 1": 45 })));
  assert.equal(first.length, 14);
  for (const layout of ["narrow", "wide", "roomy"] as const) {
    const width = LAYOUT_WIDTH[layout];
    assert.deepEqual([first[0].names[layout], first[13].names[layout]], [{ at: 0, align: "start" }, { at: 100, align: "end" }]);
    const spans = first.flatMap(({ name, names: { [layout]: place } }) => {
      if (!place) return [];
      const size = Math.min(estimateTextWidth(name, 13), width / 2);
      const at = (place.at / 100) * width;
      return [place.align === "start" ? [at, at + size] : [at - size, at]];
    });
    spans.slice(1).forEach(([from], i) => assert.ok(from >= spans[i][1], `${layout}: names ${i} and ${i + 1} touch`));
  }
});

test("a vote the source leaves out stays empty, and shares over 100 are refused", () => {
  const { first, unlisted } = drawn(roundsLayout(round("First round", { a: 45, b: 30 }), round("Runoff", { a: 52, b: 48 })));
  assert.deepEqual([first[0].x1, first[1].x0], [45, 70]);
  assert.deepEqual(unlisted, [{ round: "First round", share: 25 }]);
  const refused = roundsLayout(round("First round", { a: 70, b: 60 }), round("Runoff", { a: 52, b: 48 }));
  assert.match("problem" in refused ? refused.problem : "", /first round add up to 130/);
});

/* ── Government ────────────────────────────────────────────────────── */

const body = (id: string, kind: GovernmentBody["kind"] = "other"): GovernmentBody => ({ id, kind, name: id });
const power = (by: string, target: string): GovernmentPower => ({ by, verb: "appoints", body: target });

const parliamentary = {
  bodies: [body("electorate", "electorate"), body("lower", "legislature"), body("upper", "legislature"), body("states"), body("president", "head_of_state"), body("chancellor", "executive"), body("cabinet", "executive"), body("court", "judiciary")],
  powers: [["electorate", "lower"], ["lower", "president"], ["states", "president"], ["lower", "chancellor"], ["president", "chancellor"], ["chancellor", "cabinet"], ["president", "cabinet"], ["lower", "court"], ["upper", "court"]].map(([by, target]) => power(by, target)),
};
/** The president names senators who elect the president: powers that close a loop. */
const looped = {
  bodies: [body("electorate", "electorate"), body("house", "legislature"), body("senate", "legislature"), body("president", "head_of_state"), body("court", "judiciary")],
  powers: [["electorate", "house"], ["electorate", "senate"], ["house", "president"], ["senate", "president"], ["president", "senate"], ["president", "court"], ["court", "president"], ["electorate", "court"]].map(([by, target]) => power(by, target)),
};

/** Walks the drawn lines of one actor and returns every body they reach. */
function reached(layout: GovernmentMapLayout, actor: string): string[] {
  type Node = string;
  const links = new Map<Node, Set<Node>>();
  const join = (a: Node, b: Node) => {
    for (const [from, to] of [[a, b], [b, a]]) links.set(from, (links.get(from) ?? new Set()).add(to));
  };
  layout.channels.forEach(({ tracks, risers, height }, c) => {
    const track = tracks.find(({ by }) => by === actor);
    for (const { by, x, from, to } of risers) {
      if (by !== actor) continue;
      if (from === 0) join(`above ${c} ${x}`, to === null ? `below ${c} ${x}` : `track ${c}`);
      else join(`track ${c}`, `below ${c} ${x}`);
      if (from !== 0 || to !== null) assert.ok(track && x >= track.x0 && x <= track.x1, `a line of ${actor} misses its track`);
      assert.ok(height > 0);
    }
  });
  layout.rows.forEach(({ boxes, arrivals, passes }, r) => {
    for (const { by, x } of passes) if (by === actor) join(`below ${r} ${x}`, `above ${r + 1} ${x}`);
    for (const { power: { by, body: target }, x } of arrivals) if (by === actor) join(`below ${r} ${x}`, `body ${target}`);
    for (const { body: { id }, x0, x1 } of boxes) {
      if (id !== actor) continue;
      for (const { by, x, from } of layout.channels[r + 1].risers) if (by === actor && from === 0 && x >= x0 && x <= x1) join("start", `above ${r + 1} ${x}`);
    }
  });
  const seen = new Set<Node>(["start"]);
  for (const node of seen) for (const next of links.get(node) ?? []) seen.add(next);
  return [...seen].flatMap((node) => (node.startsWith("body ") ? [node.slice(5)] : [])).sort();
}

for (const [name, { bodies, powers }] of Object.entries({ parliamentary, looped })) {
  test(`${name}: every body's lines lead to exactly the bodies it helps to fill`, () => {
    const layout = layoutGovernment(bodies, powers);
    for (const { id } of bodies) {
      assert.deepEqual(reached(layout, id), powers.filter(({ by }) => by === id).map(({ body: target }) => target).sort(), id);
    }
  });

  test(`${name}: boxes stay apart and lines pass between them, not on top of each other`, () => {
    const { rows, channels } = layoutGovernment(bodies, powers);
    for (const { boxes, passes, arrivals } of rows) {
      boxes.forEach(({ x0, x1 }, i) => {
        assert.ok(x0 >= 0 && x1 <= 100 && (i === 0 || x0 >= boxes[i - 1].x1 + 4));
        for (const { x } of passes) assert.ok(x < x0 || x > x1, "a line runs through a box");
      });
      for (const { x, right } of arrivals) assert.ok(right - x >= 10, "no room for the verb");
    }
    for (const { risers } of channels) {
      risers.forEach((a, i) => risers.slice(i + 1).forEach((b) => {
        const overlap = (a.from ?? 0) < (b.to ?? Infinity) && (b.from ?? 0) < (a.to ?? Infinity);
        if (a.by !== b.by && overlap) assert.ok(Math.abs(a.x - b.x) >= 1, `${a.by} and ${b.by} share a line`);
      }));
    }
  });

  test(`${name}: the phone list ties every power to the body that has it`, () => {
    const { rows, rails, lanes } = listGovernment(layoutGovernment(bodies, powers));
    assert.equal(rows.filter(({ kind }) => kind === "body").length, bodies.length);
    assert.equal(rows.filter(({ kind }) => kind === "arrival").length, powers.length);
    rows.forEach((row, i) => {
      if (row.kind !== "arrival") return;
      const rail = rails.find(({ by }) => by === row.power.by);
      assert.ok(rail && i >= rail.first && i <= rail.last);
    });
    for (const a of rails) for (const b of rails) assert.ok(a === b || a.lane !== b.lane || a.last < b.first || b.last < a.first, "two rails share a lane");
    assert.ok(lanes <= 5);
  });
}

test("boxes of every row stand in the same columns", () => {
  const { rows } = layoutGovernment(parliamentary.bodies, parliamentary.powers);
  const edges = new Set(rows.slice(1).flatMap(({ boxes }) => boxes.map(({ x0 }) => x0)));
  assert.deepEqual([...edges].sort((a, b) => a - b), [3, 36, 69]);
});

test("a body stands below the ones that fill it, and the electorate comes first", () => {
  const { rows } = layoutGovernment(parliamentary.bodies, parliamentary.powers);
  assert.deepEqual(rows.map(({ boxes }) => boxes.map(({ body: { id } }) => id).sort()), [["electorate"], ["lower", "states", "upper"], ["court", "president"], ["chancellor"], ["cabinet"]]);
});

test("a body no line reaches stands at the foot, where its place claims no rank, and a head of state stays on top", () => {
  const loose = [...parliamentary.bodies, { ...body("audit"), kind: "judiciary" as const }, { ...body("crown"), kind: "head_of_state" as const }];
  const rows = layoutGovernment(loose, parliamentary.powers).rows.map(({ boxes }) => boxes.map(({ body: { id } }) => id));
  assert.ok(rows.at(-1)!.includes("audit"));
  assert.ok(rows.findIndex((row) => row.includes("crown")) < rows.findIndex((row) => row.includes("cabinet")));
});

test("a power that names an unknown body is refused", () => {
  assert.throws(() => layoutGovernment([body("a")], [power("a", "ghost")]), /ghost/);
});

/* ── Electoral systems ─────────────────────────────────────────────── */

test("the invented electorate adds up", () => {
  assert.deepEqual(VOTES, { A: 420, B: 350, C: 230 });
  for (const { votes, cToB } of DISTRICTS) {
    assert.equal(total(votes), 100);
    assert.ok(cToB <= votes.C);
  }
});

test("each rule turns the same ballots into ten seats, by its own arithmetic", () => {
  const expected: Record<ElectoralRule, [number, number, number]> = {
    plurality: [6, 3, 1],
    "two-round": [5, 4, 1],
    ranked: [5, 4, 1],
    list: [4, 4, 2],
    "mixed-compensatory": [4, 4, 2],
    "mixed-parallel": [5, 3, 2],
    block: [10, 0, 0],
  };
  for (const [rule, seats] of Object.entries(expected)) {
    const result = seatsUnder(rule as ElectoralRule);
    assert.deepEqual(PARTIES.map((id) => result[id]), seats, rule);
    assert.equal(total(result), SEATS);
  }
});

test("a district with a majority is settled at once; elsewhere no voter is lost in the second count", () => {
  for (const each of DISTRICTS) {
    const { first, final, winner } = majorityCount(each);
    const deciding = final ?? first;
    assert.equal(total(deciding), 100);
    assert.ok(deciding[winner] > 50);
  }
});

test("compensation never has to take a seat away from this electorate", () => {
  const { list } = mixedCount(true);
  assert.ok(PARTIES.every((id) => list[id] >= 0));
  assert.equal(total(list), 5);
});

test("highest averages divide by odd numbers", () => {
  // By hand: 53,000, 24,000, 23,000, 17,667 (A by 3), 10,600 (A by 5), 8,000 (B by 3) and 7,667 (C by 3) are the seven highest.
  const awards = highestAverages({ A: 53000, B: 24000, C: 23000 }, 7);
  assert.deepEqual(awards.map(({ party: who }) => who), ["A", "B", "C", "A", "A", "B", "C"]);
});

test("the list diagram may say that dividing by 1, 2, 3 gives the same seats", () => {
  const quotients = PARTIES.flatMap((id) => Array.from({ length: SEATS }, (_, i) => ({ id, value: VOTES[id] / (i + 1) })));
  const won = quotients.sort((a, b) => b.value - a.value).slice(0, SEATS);
  const result = seatsUnder("list");
  for (const id of PARTIES) assert.equal(won.filter((each) => each.id === id).length, result[id]);
});
