import assert from "node:assert/strict";
import { test } from "node:test";

import { areaLayout } from "./area";
import { beeswarm } from "./beeswarm";
import { hemicycleLayout } from "./hemicycle";
import { fittingTicks, placeLabels, spreadLabels, type LabelTarget } from "./labels";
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

test("the majority line passes between seats, with one seat fewer than a majority before it", () => {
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
    assert.equal(seats.filter((seat) => seat.x < crossing(seat.row)).length, needed - 1);
  }
});

test("a chamber without seats is refused", () => {
  assert.throws(() => hemicycleLayout(0), /whole number/);
});

test("area tiles are proportional, fill the plot and skip zero", () => {
  const tiles = areaLayout([{ key: "a", value: 60 }, { key: "b", value: 30 }, { key: "c", value: 10 }, { key: "none", value: 0 }], 2);
  const area = (key: string) => {
    const tile = tiles.find((candidate) => candidate.key === key);
    return tile ? ((tile.x1 - tile.x0) * (tile.y1 - tile.y0)) / 100 : 0;
  };
  assert.ok(Math.abs(area("a") - 60) < 0.1 && Math.abs(area("b") - 30) < 0.1 && Math.abs(area("c") - 10) < 0.1);
  assert.equal(tiles.length, 3);
  assert.throws(() => areaLayout([{ key: "x", value: -1 }]), /zero or more/);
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
  const years = [{ id: "2000", left: 10, right: 10, top: 0, bottom: 200 }, { id: "2001", left: 50, right: 50, top: 0, bottom: 200 }];
  assert.equal(nearestHit(years, 28, 190)?.id, "2000");
  assert.equal(nearestHit(years, 32, 5)?.id, "2001");
  const rows = [{ id: "a", left: 0, right: 300, top: 0, bottom: 20 }, { id: "b", left: 0, right: 300, top: 20, bottom: 40 }];
  assert.equal(nearestHit(rows, 299, 31)?.id, "b");
  assert.equal(nearestHit([], 0, 0), null);
});

test("the readout stays inside the visible area", () => {
  const room = { left: 0, top: 0, right: 320, bottom: 400 };
  const size = { width: 140, height: 60 };
  assert.deepEqual(placeReadout({ left: 96, right: 104, top: 196, bottom: 204 }, size, room), { left: 30, top: 126 });
  assert.deepEqual(placeReadout({ left: 0, right: 8, top: 10, bottom: 18 }, size, room), { left: 0, top: 28 });
  assert.deepEqual(placeReadout({ left: 300, right: 300, top: 20, bottom: 260 }, size, room), { left: 150, top: 20 });
});
