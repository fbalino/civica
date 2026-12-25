import "@/components/charts/ignore-css";

import assert from "node:assert/strict";
import { test } from "node:test";

import { findingOf, JUDGED_DAYS } from "./finding";

const row = (label: string, values: Record<number, number>) => ({
  id: label,
  label,
  samples: Object.entries(values).map(([day, value]) => ({ day: Number(day), value })),
});

test("the title names the peak the table prints, never a day outside the verdict window", () => {
  // Sri Lanka, July 2022, as archived: the furthest value of all is on day −60.
  const rows = [
    row("Rights & Freedoms", { "-90": 0, "-60": -8.0, "-30": -6.3, 0: -5.0, 30: -6.53, 60: -5.2, 90: -4.1, 120: -3.3 }),
    row("Stability", { "-30": 0, 0: -2.76, 30: -2.5 }),
  ];
  assert.equal(findingOf(rows), "Rights & Freedoms moved furthest on the days judged, to −6.5 on day +30");
  // Colombia, November 2016: the furthest value of all is on day +240.
  assert.equal(findingOf([row("Stability", { "-30": 1.8, 0: 4.3, 30: 6.18, 90: 4.6, 240: 6.7 })]), "Stability moved furthest on the days judged, to +6.2 on day +30");
});

test("a tie after rounding names every dimension in it", () => {
  const rows = [row("Democratic Quality", { 0: 0, 30: -4.33 }), row("Rule of Law", { 0: -4.34, 30: -4.1, 210: -7.1 })];
  assert.equal(findingOf(rows), "Rule of Law and Democratic Quality moved furthest on the days judged, each to −4.3");
});

test("movement only outside the window is no finding", () => {
  assert.equal(findingOf([row("Stability", { "-120": -3, 0: 0, 240: 5 })]), "No dimension moved on the days judged");
  assert.equal(findingOf([]), "No dimension moved on the days judged");
});

test("the window is the one the page's rule states", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("./page.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
  assert.match(page, new RegExp(`from day −${-JUDGED_DAYS.from} through day \\+${JUDGED_DAYS.to}`));
});
