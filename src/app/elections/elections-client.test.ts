import "@/components/charts/world/ignore-assets";
import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { electionCoverage } from "@/lib/elections/page-model";
import { AboutElections } from "./AboutElections";
import ElectionsClient from "./ElectionsClient";
import { TermsEnding, VoteCalendar } from "./NextVotes";

type Model = NonNullable<ComponentProps<typeof ElectionsClient>["elections"]>;
type Upcoming = Model["upcoming"][number];
type Past = Model["past"][number];

const NAMES = ["Kenya", "Zambia", "Sri Lanka"];
const TODAY = "2026-12-25";

const item = (name: string, date: string) => ({ id: `${name}-${date}`, country: NAMES.indexOf(name), type: "legislative", date, source: null });
const dated = (name: string, date: string): Upcoming => ({ ...item(name, date), projected: false, status: "tentative" });
const projected = (name: string, date: string): Upcoming => ({ ...item(name, date), projected: true, status: "projected" });
const past = (name: string, date: string, more: Partial<Past> = {}): Past => ({ ...item(name, date), chamber: null, system: null, turnout: null, results: [], related: [], ...more });

const model = (more: Partial<Model>): Model => ({
  countries: NAMES.map((name) => ({ slug: name.toLowerCase(), name, iso2: null, continent: null })),
  sources: [],
  upcoming: [],
  datePassed: [],
  lapsedEstimates: 0,
  past: [],
  ...more,
});

const router = {} as NonNullable<ComponentProps<typeof AppRouterContext>["value"]>;
const render = (element: ReactElement) => renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router }, element));
const page = (elections: Model | null) => render(createElement(ElectionsClient, { elections, countryCoverage: {} }));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

test("an election whose date has gone by is never called the next one", () => {
  const text = words(render(createElement(VoteCalendar, { today: TODAY, model: model({ upcoming: [dated("Kenya", "2027-08-10")], datePassed: [dated("Zambia", "2026-08-13")] }) })));
  assert.match(text, /The next vote with a date on record is in Kenya, on August 10, 2027/);
  assert.match(text, /1 date ahead, 1 date gone by without a recorded result/);
  assert.match(text, /Zambia Legislative Aug 13, 2026 Date passed, result not yet recorded/);
  assert.match(text, /Kenya Legislative Aug 10, 2027 Tentative date in the source/);
});

test("an estimated year is never given a day, and never stands on the calendar", () => {
  const elections = model({ upcoming: [projected("Kenya", "2028-05-01"), projected("Zambia", "2028-09-01"), projected("Sri Lanka", "2029-01-01")] });
  const text = words(render(createElement(TermsEnding, { model: elections })));
  assert.match(text, /2 legislatures reach the end of their term in 2028, more than in any other year/);
  assert.match(text, /Est\. 2028 2 countries Kenya Zambia/);
  assert.match(text, /No source has confirmed a date/);
  assert.doesNotMatch(text, /May|Sep/);
  assert.equal(render(createElement(VoteCalendar, { today: TODAY, model: elections })), "");
});

test("estimates whose year has ended are counted, not listed as past elections", () => {
  const elections = model({ upcoming: [projected("Kenya", "2028-05-01")], lapsedEstimates: 3 });
  assert.match(words(render(createElement(TermsEnding, { model: elections }))), /3 estimates are left out because their year has ended and Civica has no newer date\./);
  assert.match(words(page(elections)), /No past vote is on record/);
});

test("a vote shows every party whole, largest first, and says seats where it means seats", () => {
  const name = "National People's Power Alliance of the Island Republic";
  const text = words(
    page(model({ past: [past("Sri Lanka", "2024-11-14", { chamber: "Parliament", results: [{ label: name, color: null, seats: 159 }, { label: "Labour Party", color: null, seats: 1 }] })] })),
  );
  assert.ok(text.includes(`${name} 159 Labour Party 1`), text);
  assert.match(text, /Nov 14 .*Sri Lanka Parliament/);
  assert.match(text, /2024 1 vote, 1 with seats/);
  assert.doesNotMatch(text, /% of (the )?votes/);
});

test("what is not on record is said for each vote, and a president's winner is not a party's seats", () => {
  const text = words(page(model({ past: [past("Kenya", "2022-08-09", { type: "presidential" }), past("Zambia", "2021-08-12")] })));
  assert.match(text, /Kenya President No turnout on record.*?Winner not on record/);
  assert.match(text, /Zambia Legislature No turnout on record.*?Seats by party not on record/);
});

test("every past vote is in the page, the newest year open and the others folded", () => {
  const html = page(model({ past: [past("Kenya", "2024-01-01"), past("Zambia", "2020-01-01")] }));
  assert.match(html, /<details class="disclosure disclosure--row" open=""><summary><span class="disclosure__summary"><span class="politics-year">2024/);
  assert.match(html, /<details class="disclosure disclosure--row"><summary><span class="disclosure__summary"><span class="politics-year">2020/);
  assert.match(html, /href="\/country\/zambia"/);
  assert.match(words(html), /2 past votes/);
});

test("a full year shows its first votes and unfolds the rest in place", () => {
  const votes = Array.from({ length: 14 }, (_, i) => past("Kenya", `2024-01-${String(28 - i)}`));
  assert.match(words(page(model({ past: votes }))), /The other 2 in 2024 Jan 16 /);
});

test("an outage is not an empty record", () => {
  const text = words(page(null));
  assert.match(text, /temporarily unavailable\. This does not mean that no elections are on record/);
  assert.doesNotMatch(text, /No past vote/);
});

test("the page says how many rows are held back, whose terms apply, and that seats are added up here", () => {
  const coverage = electionCoverage();
  const text = words(render(createElement(AboutElections, { coverage })));
  assert.ok(text.includes(`${coverage.quarantinedRows} rows are held back`));
  assert.match(text, /IPU Parline , CC BY-NC-SA 4\.0/);
  assert.match(text, /added up by Civica/);
});
