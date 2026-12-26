import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { openingAnswers } from "@/app/(reader)/country/[slug]/_sections/opening";
import { leadersFigure } from "@/app/(reader)/country/[slug]/_sections/leaders";
import type { Cite } from "@/app/(reader)/country/[slug]/_sections/notes";
import { inStateFirstOrder } from "@/lib/db/queries-officeholders";
import { topOffices, type OfficeRecord } from "@/lib/home/officeholders";
import { NO_ELECTIONS } from "./elections";
import { readOfficeholders } from "./officeholders";
import { principalsOf } from "./principals";

// The head of government took office first and is listed first here, so neither
// the date nor the order of the record can pass for the rule.
const row = (personName: string, officeType: string, officeName: string, startDate: string) => ({ personName, officeType, officeName, startDate, endDate: null, isCurrent: true, partyName: null, partyColor: null, photoUrl: null, dateOfBirth: null, photoLicense: null, photoCredit: null });
const ROWS = [row("Zed Premier", "head_of_government", "Prime Minister of Ardenia", "2001-05-06"), row("Ana Sovereign", "head_of_state", "Queen of Ardenia", "2025-03-19")];
const TODAY = "2026-12-08";
const cite = ((...keys: string[]) => keys.map((key, i) => ({ kind: "publisher", mark: String(i + 1), id: `source-${key}`, name: `Publisher ${key}` }))) as unknown as Cite;
const stateFirst = (html: string) => {
  const [state, head] = ["Ana Sovereign", "Zed Premier"].map((name) => html.indexOf(name));
  assert.ok(state >= 0 && head >= 0);
  assert.ok(state < head, "the head of state is read before the head of government");
};
const read = () => readOfficeholders({ rows: ROWS, government: null, list: null, rosterDay: null, today: TODAY });

test("the opening of a country page names the head of state first", () => {
  const { posts } = read();
  stateFirst(renderToStaticMarkup(openingAnswers({ head: posts.head_of_government, state: posts.head_of_state, lapsed: null, authority: null, chambers: [], seatSources: [], legislature: null, allAppointed: false, partyList: null, seatsInWords: null, elections: NO_ELECTIONS }, cite)));
});

test("where both took office on one day, the last change at the top is told of the head of state", () => {
  const rows = ROWS.map((each) => ({ ...each, startDate: "2025-03-19" }));
  const { posts } = readOfficeholders({ rows, government: null, list: null, rosterDay: null, today: TODAY });
  const html = renderToStaticMarkup(openingAnswers({ head: posts.head_of_government, state: posts.head_of_state, lapsed: null, authority: null, chambers: [], seatSources: [], legislature: null, allAppointed: false, partyList: null, seatsInWords: null, elections: NO_ELECTIONS }, cite));
  assert.match(html.slice(html.indexOf("Last change at the top")), /Queen: Ana Sovereign\./);
});

test("the chart of the two leaders keeps the head of state on the first row, though the other has been in office longer", () => {
  const reading = read();
  const { principals } = principalsOf({ ...reading, government: null, today: TODAY });
  const html = renderToStaticMarkup(leadersFigure({ slug: "ardenia", principals, posts: reading.posts, readOn: TODAY }, cite));
  assert.match(html, /chart-figure/);
  // The title compares the two by length of service; the rows do not.
  stateFirst(html.slice(html.indexOf("</h3>")));
});

test("the home page's card names the head of state first", () => {
  const records = ROWS.map((each, i) => ({ ...each, personId: `p${i}`, jurisdictionId: "j", jurisdictionName: "Ardenia", jurisdictionStatus: "sovereign_state", start: each.startDate, contradicted: false })) as unknown as OfficeRecord[];
  assert.deepEqual(topOffices(records, "j").map(({ name }) => name), ["Ana Sovereign", "Zed Premier"]);
});

test("a downloaded file lists the head of state's body, office and term first, and leaves the rest as they came", () => {
  const offices = [{ bodyId: "cabinet", officeType: "cabinet" }, { bodyId: "cabinet", officeType: "head_of_government" }, { bodyId: "crown", officeType: "head_of_state" }];
  const ordered = inStateFirstOrder([{ id: "house" }, { id: "cabinet" }, { id: "crown" }], offices, [{ officeType: "head_of_government" }, { officeType: "head_of_state" }]);
  assert.deepEqual(ordered.bodies.map(({ id }) => id), ["crown", "cabinet", "house"]);
  assert.deepEqual(ordered.offices.map(({ officeType }) => officeType), ["head_of_state", "head_of_government", "cabinet"]);
  assert.deepEqual(ordered.terms.map(({ officeType }) => officeType), ["head_of_state", "head_of_government"]);
});
