import assert from "node:assert/strict";
import { test } from "node:test";

import { beeswarm } from "./beeswarm";
import { hemicycleLayout } from "./hemicycle";
import { fittingTicks, flagLabels, placeLabels, spreadLabels, type LabelTarget } from "./labels";
import { estimateTextWidth } from "./measure";
import { nearestHit, placeReadout } from "./nearest";

/** Deterministic values in [0, 1). */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test("swarm dots never overlap at the planned width or any wider one, and keep their value", () => {
  const next = sequence(7);
  const items = Array.from({ length: 194 }, (_, i) => ({ key: `c${i}`, at: 40 + next() * 30, r: 3 }));
  const swarm = beeswarm(items, { width: 240 });
  for (const width of [240, 390, 1100]) {
    const dots = items.map(({ key, at }) => ({ x: (at / 100) * width, y: ((swarm.y.get(key) as number) / 100) * swarm.height }));
    for (let i = 0; i < dots.length; i += 1) {
      for (let j = i + 1; j < dots.length; j += 1) {
        assert.ok(Math.hypot(dots[i].x - dots[j].x, dots[i].y - dots[j].y) > 5.9, `${i} and ${j} overlap at ${width}px`);
      }
    }
    assert.ok(dots.every((dot) => dot.y >= 3 && dot.y <= swarm.height - 3), "a dot leaves the plot");
  }
});

test("a swarm does not depend on input order and leaves lone dots on the centre line", () => {
  const items = [{ key: "a", at: 10, r: 4 }, { key: "b", at: 10.2, r: 4 }, { key: "c", at: 80, r: 4 }];
  assert.deepEqual([...beeswarm(items).y].sort(), [...beeswarm([...items].reverse()).y].sort());
  assert.equal(beeswarm(items).y.get("c"), 50);
});

test("a swarm's dots stand in even rows, balanced about the centre, with its subject on it", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ key: `c${i}`, at: 50, r: 4 }));
  const { y, height } = beeswarm(items, { first: "c5" });
  assert.equal(height, 63, "seven rows of nine pixels");
  assert.equal(y.get("c5"), 50);
  assert.deepEqual([...y.values()].sort((a, b) => a - b), [7.14, 21.43, 35.71, 50, 64.29, 78.57, 92.86]);
});

test("every chamber size is seated exactly, without overlapping seats", () => {
  for (const total of [1, 2, 3, 5, 8, 13, 20, 31, 60, 99, 100, 150, 179, 338, 435, 543, 577, 630, 650, 2980]) {
    const { seats, seatRadius, width, height } = hemicycleLayout(total);
    assert.equal(seats.length, total);
    let closest = Infinity;
    for (let i = 0; i < seats.length; i += 1) {
      for (let j = i + 1; j < seats.length; j += 1) {
        closest = Math.min(closest, Math.hypot(seats[i].x - seats[j].x, seats[i].y - seats[j].y));
      }
    }
    assert.ok(closest >= seatRadius * 2, `${total} seats overlap: ${closest}`);
    for (const seat of seats) {
      assert.ok(seat.x >= seatRadius && seat.x <= width - seatRadius, `${total}: seat outside the drawing`);
      assert.ok(seat.y >= seatRadius && seat.y <= height - seatRadius, `${total}: seat outside the drawing`);
    }
  }
});

test("seats are one size in every chamber, so a bigger chamber is a bigger drawing", () => {
  const [small, large] = [hemicycleLayout(99), hemicycleLayout(650)];
  assert.equal(small.seatRadius, large.seatRadius);
  assert.ok(large.width > small.width * 2);
});

test("the majority line passes between seats, right after the last one a majority needs", () => {
  for (const [total, needed] of [[99, 50], [100, 51], [179, 90], [630, 316], [31, 16]]) {
    const { seats, majority, seatRadius } = hemicycleLayout(total);
    assert.ok(majority);
    assert.equal(majority.threshold, needed);
    const line = [...majority.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])]);
    for (const seat of seats) {
      for (let i = 1; i < line.length; i += 1) {
        const [[x1, y1], [x2, y2]] = [line[i - 1], line[i]];
        const t = Math.max(0, Math.min(1, ((seat.x - x1) * (x2 - x1) + (seat.y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2 || 1)));
        const distance = Math.hypot(seat.x - x1 - t * (x2 - x1), seat.y - y1 - t * (y2 - y1));
        assert.ok(distance >= seatRadius - 0.02, `the line for ${total} seats crosses a seat`);
      }
    }
    const crossing = (row: number) => line[row * 2][0];
    assert.equal(seats.filter((seat) => seat.x < crossing(seat.row)).length, needed);
  }
});

test("a chamber without seats is refused", () => {
  assert.throws(() => hemicycleLayout(0), /whole number/);
});

test("crowded end labels move apart, keep their order and stay in the plot", () => {
  const placed = spreadLabels(
    [{ key: "a", at: 4, size: 16 }, { key: "b", at: 6, size: 16 }, { key: "c", at: 150, size: 16 }, { key: "d", at: 199, size: 16 }],
    200,
  );
  assert.deepEqual([...placed], [["a", 8], ["b", 24], ["c", 150], ["d", 192]]);
});

test("labels that already fit do not move", () => {
  assert.deepEqual([...spreadLabels([{ key: "b", at: 80, size: 16 }, { key: "a", at: 40, size: 16 }], 200)], [["a", 40], ["b", 80]]);
});

test("a dot with room around it is named on its right, and one at the right edge on its left", () => {
  const alignOf = (x: number) => placeLabels([{ key: "a", label: "Uruguay", x, y: 50, r: 5 }], { height: 200 }).placed[0]?.align;
  assert.equal(alignOf(40), "start");
  assert.equal(alignOf(98), "end");
});

test("placed names cover no dot and no other name in the narrow layout and at every greater width", () => {
  const next = sequence(21);
  const targets: LabelTarget[] = Array.from({ length: 24 }, (_, i) => ({ key: `p${i}`, label: `Party ${i}`, x: 5 + next() * 90, y: 5 + next() * 90, r: 5 }));
  const { placed, unplaced } = placeLabels(targets, { height: 300, gutter: 40 });
  assert.equal(placed.length + unplaced.wide.length, targets.length);
  assert.equal(placed.filter((label) => !label.wideOnly).length + unplaced.narrow.length, targets.length);
  assert.ok(unplaced.wide.length < unplaced.narrow.length, "a wider plot has room for more names");
  for (const width of [230, 300, 440, 700, 1200]) {
    const boxes = placed.filter((label) => width >= 440 || !label.wideOnly).map((label) => {
      const size = estimateTextWidth(label.label);
      const x = (label.x / 100) * width + label.dx - (label.align === "end" ? size : label.align === "center" ? size / 2 : 0);
      const y = (label.y / 100) * 300 + label.dy;
      return { left: x, right: x + size, top: y - 8, bottom: y + 8 };
    });
    boxes.forEach((a, i) => {
      assert.ok(a.left >= 0 && a.right <= width, "a name leaves the plot");
      boxes.slice(i + 1).forEach((b) => {
        assert.ok(a.right <= b.left + 0.01 || b.right <= a.left + 0.01 || a.bottom <= b.top || b.bottom <= a.top, `names overlap at ${width}px`);
      });
      for (const target of targets) {
        const [cx, cy] = [(target.x / 100) * width, (target.y / 100) * 300];
        const inside = cx + 5 > a.left + 0.01 && cx - 5 < a.right - 0.01 && cy + 5 > a.top + 0.01 && cy - 5 < a.bottom - 0.01;
        assert.ok(!inside, `a name covers a dot at ${width}px`);
      }
    });
  }
});

test("tick labels thin out on a narrow plot but both ends of the axis keep theirs", () => {
  const ticks = Array.from({ length: 13 }, (_, i) => ({ at: (i / 12) * 100, label: String(1900 + i * 10) }));
  const [roomy, wide, narrow] = [900, 330, 160].map((width) => fittingTicks(ticks, width));
  assert.equal(roomy.length, 13);
  assert.ok(wide.length < 13 && narrow.length >= 3);
  for (const kept of [roomy, wide, narrow]) assert.deepEqual([kept[0], kept.at(-1)], [0, 12]);
});

test("an uneven last tick is kept and its crowded neighbour gives way", () => {
  const ticks = [1996, 2000, 2005, 2010, 2015, 2020, 2024].map((year) => ({ at: ((year - 1996) / 28) * 100, label: String(year) }));
  const shown = (width: number) => fittingTicks(ticks, width).map((i) => ticks[i].label);
  assert.deepEqual(shown(700), ["1996", "2000", "2005", "2010", "2015", "2020", "2024"]);
  assert.deepEqual(shown(180), ["1996", "2005", "2015", "2024"]);
  assert.deepEqual(shown(130), ["1996", "2010", "2024"]);
  assert.deepEqual(fittingTicks([], 100), []);
});

test("the nearest mark is found by the shape it presents", () => {
  const zone = { left: 0, right: 300, top: 0, bottom: 200 };
  const years = [{ id: "2000", left: 10, right: 10, top: 0, bottom: 200, zone }, { id: "2001", left: 250, right: 250, top: 0, bottom: 200, zone }];
  assert.equal(nearestHit(years, 128, 190)?.id, "2000");
  assert.equal(nearestHit(years, 132, 5)?.id, "2001");
  const rows = [{ id: "a", left: 0, right: 300, top: 0, bottom: 20, zone }, { id: "b", left: 0, right: 300, top: 20, bottom: 40, zone }];
  assert.equal(nearestHit(rows, 299, 31)?.id, "b");
  assert.equal(nearestHit([], 0, 0), null);
});

test("empty paper and text outside the drawing read no mark", () => {
  const zone = { left: 0, right: 300, top: 0, bottom: 200 };
  const dot = { id: "dot", left: 95, right: 105, top: 95, bottom: 105, zone };
  assert.equal(nearestHit([dot], 130, 100)?.id, "dot");
  assert.equal(nearestHit([dot], 250, 100), null);
  const lastRow = { id: "row", left: 0, right: 300, top: 180, bottom: 200, zone };
  assert.equal(nearestHit([lastRow], 40, 205)?.id, "row");
  assert.equal(nearestHit([lastRow], 40, 230), null, "a list under the rows is not the last row");
});

const paper = { room: { left: 0, top: 0, right: 320, bottom: 600 }, words: [], end: 400 };
const bubble = { width: 140, height: 60 };
const dotAt = (x: number, y: number) => ({ left: x - 4, right: x + 4, top: y - 4, bottom: y + 4 });

test("the readout stands above its mark, below it at the top, and beside a crosshair", () => {
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, paper), { left: 30, top: 126, docked: false });
  assert.deepEqual(placeReadout(dotAt(4, 14), bubble, paper), { left: 0, top: 28, docked: false });
  assert.deepEqual(placeReadout({ left: 300, right: 300, top: 20, bottom: 260 }, bubble, paper), { left: 150, top: 20, docked: false });
});

test("the readout never covers the chart's own words", () => {
  const above = { left: 80, right: 120, top: 150, bottom: 166 };
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, { ...paper, words: [above] }), { left: 30, top: 214, docked: false });
  const everywhere = { left: 0, right: 320, top: 0, bottom: 400 };
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, { ...paper, words: [everywhere] }), { left: 96, top: 410, docked: true });
});

test("on a phone the readout docks under the chart, over it, or at the edge of the screen", () => {
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, { ...paper, docked: true }), { left: 0, top: 410, docked: true });
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, { ...paper, end: 1400, docked: true }), { left: 0, top: 530, docked: true });
  const above = { ...paper, room: { ...paper.room, top: -200 }, end: 580, docked: true };
  assert.deepEqual(placeReadout(dotAt(100, 200), bubble, above), { left: 0, top: -70, docked: true });
  assert.deepEqual(placeReadout(dotAt(100, 560), bubble, { ...paper, end: 1400, docked: true }), { left: 0, top: 10, docked: true });
});

test("a name on a calendar stands at its own date, off every other name and pointer", () => {
  const crowd = [5, 9, 11, 40, 41, 42, 43, 60, 88, 93, 97, 99].map((at, i) => ({ key: String(i), at, label: `${i + 1} A country` }));
  for (const width of [270, 480, 840]) {
    const { labels, lines } = flagLabels(crowd, width);
    assert.equal(labels.length, crowd.length);
    const boxes = labels.map(({ at, label, line, align }) => {
      const x = (at / 100) * width;
      const size = estimateTextWidth(label) + 4;
      return { x, line, from: align === "start" ? x : x - size, to: align === "start" ? x + size : x };
    });
    boxes.forEach((a, i) => {
      assert.ok(a.line < lines && a.from >= 0 && a.to <= width + 7, `${width}: name ${i} leaves the plot`);
      boxes.forEach((b, j) => {
        if (i === j) return;
        assert.ok(a.line !== b.line || a.to <= b.from || b.to <= a.from, `${width}: names ${i} and ${j} touch`);
        if (width > 270) assert.ok(!(b.line > a.line && b.x > a.from && b.x < a.to), `${width}: the pointer of ${j} runs through name ${i}`);
      });
    });
  }
});
