import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { governmentSection } from "@/app/(reader)/country/[slug]/_sections/government";
import { leadersFigure } from "@/app/(reader)/country/[slug]/_sections/leaders";
import type { Cite } from "@/app/(reader)/country/[slug]/_sections/notes";
import { cabinetOf, type LeaderRow } from "./leaders";
import { principalsOf } from "./principals";
import { readGovernment } from "./powers";
import { topPosts } from "./top-posts";

type Rows = Parameters<typeof principalsOf>[0]["rows"];
const TODAY = "2026-12-08";
const cite = ((...keys: string[]) => keys.map((key, i) => ({ kind: "publisher", mark: String(i + 1), id: `source-${key}`, name: `Publisher ${key}` }))) as unknown as Cite;
const row = (personName: string, officeType: string, officeName: string, startDate: string | null): Rows[number] => ({ personName, officeType, officeName, startDate, endDate: null, isCurrent: true, partyName: null, partyColor: null, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null });
const factbook = (state: string, head: string) => ({ "Executive branch": { "chief of state": state, "head of government": head } });
function draw(rows: Rows, government: unknown = null): string {
  const posts = topPosts(rows, government, TODAY);
  const { principals } = principalsOf({ rows, posts, government, rosterDay: null, today: TODAY });
  return renderToStaticMarkup(leadersFigure({ slug: "ardenia", principals, posts, readOn: TODAY }, cite));
}

test("one leader is written and never drawn on a line of time", () => {
  const html = draw([row("Ana Sample", "head_of_state", "President of Ardenia", "2025-03-01"), row("Ana Sample", "head_of_government", "President of Ardenia", "2025-03-01")]);
  assert.match(html, /<h3[^>]*>Ana Sample is head of state and government<\/h3>/);
  assert.match(html, /In office since March 1, 2025/);
  assert.doesNotMatch(html, /chart-figure|<svg/);
});

test("two leaders share a line only when both have a first day", () => {
  const both = draw([row("Ana Sample", "head_of_state", "Queen of Ardenia", "2017-03-19"), row("Leo Example", "head_of_government", "Prime Minister of Ardenia", "2025-05-06")]);
  assert.match(both, /<figure class="chart-figure" id="leaders"/);
  assert.match(both, /Ana Sample has been in office longer, since March 2017/);
  const one = draw([row("Ana Sample", "head_of_state", "Queen of Ardenia", null), row("Leo Example", "head_of_government", "Prime Minister of Ardenia", "2025-05-06")]);
  assert.match(one, /<section class="figure-section" id="leaders"/);
  assert.match(one, /No start date on record/);
  assert.doesNotMatch(one, /chart-figure/);
});

test("a source that names somebody for both reasons stands once under the figure", () => {
  const html = draw([row("Federal Council", "head_of_state", "Head of State", null)], factbook("President Ana SAMPLE (since 1 January 2026)", "President Ana SAMPLE (since 1 January 2026)"));
  const line = html.slice(html.indexOf("source-line"));
  assert.equal(line.match(/#source-cia"/g)?.length, 1);
});

test("a minister of many posts keeps every one, and a list without ministers still says its day", () => {
  const minister = (officeName: string): LeaderRow => ({ personName: "Bea Busy", officeName, officeType: "cabinet", partyName: null, startDate: null, endDate: null, isCurrent: true });
  const section = (cabinet: ReturnType<typeof cabinetOf>, others: { label: string; people: { name: string; role: string }[] }[]) =>
    renderToStaticMarkup(governmentSection({ name: "Ardenia", slug: "ardenia", government: null, reading: readGovernment(null, {}), remarks: [], isOwnState: true, leaders: null, cabinet, others, vacant: ["Planning"], isUnsourced: false, isRoster: true, rosterDate: "April 30, 2025", isRosterOld: false, rosterBefore: null }, cite));
  const busy = section(cabinetOf(["Min. of Health", "Min. of Culture", "Min. of Sport"].map(minister)), []);
  assert.match(busy, /Health; Culture; 1 more/);
  assert.match(busy, /Everybody with more than two posts, in full[\s\S]*Health; Culture; Sport/);
  assert.match(busy, /Vacant, or with nobody on record[\s\S]*Planning\./);
  const bank = section([], [{ label: "Central bank", people: [{ name: "Ada Bank", role: "Governor" }] }]);
  assert.match(bank, /Other posts on record[\s\S]*As listed on April 30, 2025\.[\s\S]*Ada Bank/);
});
