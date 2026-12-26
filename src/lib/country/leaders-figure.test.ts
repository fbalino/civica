import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { governmentSection } from "@/app/(reader)/country/[slug]/_sections/government";
import { openingAnswers, type OpeningInput } from "@/app/(reader)/country/[slug]/_sections/opening";
import { leadersFigure } from "@/app/(reader)/country/[slug]/_sections/leaders";
import type { Cite } from "@/app/(reader)/country/[slug]/_sections/notes";
import { cabinetOf, type LeaderRow } from "./leaders";
import { readOfficeholders } from "./officeholders";
import { principalsOf } from "./principals";
import { readGovernment } from "./powers";
import { topPosts } from "./top-posts";
import { NO_ELECTIONS } from "./elections";
import type { HeadsList } from "@/lib/factbook/listed-heads";

type Rows = Parameters<typeof principalsOf>[0]["given"];
const TODAY = "2026-12-08";
const cite = ((...keys: string[]) => keys.map((key, i) => ({ kind: "publisher", mark: String(i + 1), id: `source-${key}`, name: `Publisher ${key}` }))) as unknown as Cite;
const row = (personName: string, officeType: string, officeName: string, startDate: string | null): Rows[number] => ({ personName, officeType, officeName, startDate, endDate: null, isCurrent: true, partyName: null, partyColor: null, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null });
const factbook = (state: string, head: string) => ({ "Executive branch": { "chief of state": state, "head of government": head } });
function draw(rows: Rows, government: unknown = null, list: HeadsList | null = null): string {
  const reading = readOfficeholders({ rows, government, list, rosterDay: null, today: TODAY });
  const { principals } = principalsOf({ ...reading, government, today: TODAY });
  return renderToStaticMarkup(leadersFigure({ slug: "ardenia", principals, posts: reading.posts, readOn: TODAY }, cite));
}

const NOTHING: Omit<OpeningInput, "head" | "state"> = { lapsed: null, authority: null, chambers: [], seatSources: [], legislature: null, allAppointed: false, partyList: null, seatsInWords: null, elections: NO_ELECTIONS };
const words = (html: string) => html.replace(/<sup[\s\S]*?<\/sup>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1");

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

test("a newer list of the CIA: the page gives no answer of its own, and says who names whom on which day", () => {
  const rows = [row("Ana Sample", "head_of_state", "President of Ardenia", "2022-10-17"), row("Tom Example", "head_of_government", "Prime Minister of Ardenia", "2022-10-27")];
  const government = factbook("President Leo BEFORE (since 13 October 2022)", "Prime Minister Tom EXAMPLE (since 27 October 2022)");
  const list = { listedOn: "2026-11-03", readOn: TODAY, heads: [{ title: "Pres.", name: "Ana SAMPLE" }, { title: "Prime Min.", name: "Mia al-NEWCOMER" }] };
  const { head_of_government: head, head_of_state: state } = topPosts(rows, government, TODAY, list);
  const said = words(renderToStaticMarkup(openingAnswers({ ...NOTHING, head, state }, cite)));
  assert.match(said, /Mia al-Newcomer or Tom Example Head of government: the sources differ\. The CIA’s list of world leaders of November 3, 2026 names Mia al-Newcomer, Prime Minister\. Wikidata names Tom Example, Prime Minister, since October 27, 2022\./);
  assert.match(said, /Ana Sample President\. Head of state\. Wikidata has Ana Sample as head of state since October 17, 2022, but in January 2026 the CIA World Factbook still named Leo Before\./);
  assert.match(said, /Last change at the top The sources date it differently/);
  const html = draw(rows, government, list);
  assert.doesNotMatch(html, /chart-figure/);
  assert.match(words(html), /Mia al-Newcomer Prime Minister Named by the CIA as head of government No start date on record/);
  assert.match(words(html), /Ana Sample President of Ardenia The sources disagree on the start date/);
  assert.match(html, /#source-roster"/);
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

test("another first day in the Factbook stands under the name, in the opening, and beside the last change", () => {
  const rows = [row("Ana Sample", "head_of_state", "President of Ardenia", "2018-02-15"), row("Leo Example", "head_of_government", "Prime Minister of Ardenia", "2022-12-28")];
  const government = { "Executive branch": { ...factbook("President Ana SAMPLE (since 19 June 2024)", "Prime Minister Leo EXAMPLE (since 25 January 2023)")["Executive branch"], "most recent election date": "29 May 2024" } };
  const { head_of_government: head, head_of_state: state } = topPosts(rows, government, TODAY, null);
  const said = words(renderToStaticMarkup(openingAnswers({ ...NOTHING, head, state }, cite)));
  assert.match(said, /Head of government since December 28, 2022\. The CIA World Factbook gives January 25, 2023\./);
  assert.match(said, /Head of state since February 15, 2018\. The CIA World Factbook counts from the term that began on June 19, 2024\./);
  assert.match(said, /Last change at the top December 28, 2022 Prime Minister: Leo Example\. The CIA World Factbook gives January 25, 2023\./);
  const figure = words(draw(rows, government));
  assert.match(figure, /The CIA World Factbook gives January 25, 2023\./);
  assert.match(figure, /The CIA World Factbook counts from the term that began on June 19, 2024\./);
});

test("the opening tells why a name on record is left out, and does not print it", () => {
  const rows = [row("Ana Sample", "head_of_state", "President of Ardenia", "2020-08-02"), row("Mickey Vandal", "head_of_government", "Prime Minister of Ardenia", "2020-08-02")];
  const government = factbook("President Ana SAMPLE (since 2 August 2020)", "President Ana SAMPLE (since 2 August 2020)");
  const list = { listedOn: "2025-09-25", readOn: TODAY, heads: [{ title: "Pres.", name: "Ana SAMPLE" }, { title: "Prime Min.", name: "Leo PREMIER" }] };
  const { head_of_government: head, head_of_state: state } = topPosts(rows, government, TODAY, list);
  const html = renderToStaticMarkup(openingAnswers({ ...NOTHING, head, state }, cite)) + draw(rows, government, list);
  assert.match(words(html), /Ana Sample President\. Head of state and head of government since August 2, 2020\. The name Wikidata gives for the prime minister is not shown, because the CIA’s list of world leaders of September 25, 2025 names Leo Premier in that post\./);
  assert.doesNotMatch(html, /Vandal|sources differ/);
});
