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

const item = (name: string, date: string) => ({ id: `${name}-${date}`, country: NAMES.indexOf(name), date, source: null });
const dated = (name: string, date: string, when: string): Upcoming => ({ ...item(name, date), votes: "Legislative election", when, remark: "on record, may change", branch: "legislative" });
const projected = (name: string, year: string): Upcoming => ({ ...dated(name, year, `Est. ${year}`), remark: "estimated from the length of the term", projected: true });
const past = (name: string, date: string, more: Partial<Past> = {}): Past => ({ ...item(name, date), type: "legislative", ...more });

const model = (more: Partial<Model>): Model => ({
  countries: NAMES.map((name) => ({ slug: name.toLowerCase(), name, iso2: null, continent: null })),
  sources: [],
  upcoming: [],
  datePassed: [],
  termOver: [],
  unsettled: [],
  past: [],
  ...more,
});

const router = {} as NonNullable<ComponentProps<typeof AppRouterContext>["value"]>;
const render = (element: ReactElement) => renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router }, element));
const page = (elections: Model | null) => render(createElement(ElectionsClient, { elections, countriesWithCompiledResults: [] }));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

test("an election whose date has gone by is never called the next one", () => {
  const text = words(render(createElement(VoteCalendar, { today: TODAY, model: model({ upcoming: [dated("Kenya", "2027-08-10", "August 10, 2027")], datePassed: [dated("Zambia", "2026-08-13", "August 13, 2026")] }) })));
  assert.match(text, /The next election with a known date is in Kenya, on August 10, 2027: legislative election/);
  assert.match(text, /a day or a month for 1 upcoming election.*1 date has passed with no result in Civica’s data August 13, 2026, Zambia , legislative election/);
  assert.match(text, /Kenya Legislative election August 10, 2027 On record, may change/);
});

test("a vote known only by its year is not called a passed date before the year ends", () => {
  const text = words(render(createElement(VoteCalendar, { today: TODAY, model: model({ upcoming: [dated("Kenya", "2027-08-10", "August 10, 2027")], datePassed: [dated("Zambia", "2026", "2026")] }) })));
  assert.match(text, /1 election was due, with no result in Civica’s data 2026, Zambia , legislative election/);
  assert.doesNotMatch(text, /have passed|has passed/);
});

test("an estimated year is never given a day, and never stands on the calendar", () => {
  const elections = model({ upcoming: [projected("Kenya", "2028"), projected("Zambia", "2028"), dated("Sri Lanka", "2029", "2029")] });
  const text = words(render(createElement(TermsEnding, { model: elections })));
  assert.match(text, /3 countries have an election with only a year, not a date/);
  assert.match(text, /2029 1 election Sri Lanka Legislative election .*Est\. 2028 2 elections Kenya Legislative election Zambia/);
  assert.match(text, /No source gives a date for \d+ elections?, which Civica estimates from the length of the term\./);
  assert.equal(render(createElement(VoteCalendar, { today: TODAY, model: elections })), "");
});

test("a term that has run out is named without a year still to come, and is no past election", () => {
  const elections = model({ upcoming: [projected("Kenya", "2028")], termOver: [projected("Zambia", "2026")] });
  const text = words(render(createElement(TermsEnding, { model: elections })));
  assert.match(text, /No source gives a date for 1 election/);
  assert.match(text, /Term has ended 1 country with no newer election in Civica’s data Zambia/);
  assert.doesNotMatch(text, /Est\. 2026/);
  assert.match(words(page(elections)), /No past elections in Civica’s data/);
});

test("a vote shows every party whole, largest first, and says seats where it means seats", () => {
  const name = "National People's Power Alliance of the Island Republic";
  const text = words(
    page(model({ past: [past("Sri Lanka", "2024-11-14", { contests: [{ id: "one", chamber: "Parliament", results: [{ label: name, seats: 159 }, { label: "Labour Party", seats: 1 }] }] })] })),
  );
  assert.ok(text.includes(`${name} 159 Labour Party 1`), text);
  assert.match(text, /November 14 .*Sri Lanka Parliament/);
  assert.match(text, /2024 1 election, 1 with seats/);
  assert.doesNotMatch(text, /% of (the )?votes/);
});

test("what is not on record is said for each vote, and a president's winner is not a party's seats", () => {
  const text = words(page(model({ past: [past("Kenya", "2022-08-09", { type: "presidential" }), past("Zambia", "2021-08-12")] })));
  assert.match(text, /Kenya President No turnout data.*?No winner listed/);
  assert.match(text, /Zambia Legislature No turnout data.*?No result by party/);
});

test("a vote no voter took part in has no missing turnout, and says how it was held", () => {
  const text = words(page(model({ past: [past("Kenya", "2022-08-09", { type: "presidential", indirect: true }), past("Zambia", "2021-08-12", { indirect: true, turnoutElsewhere: true, contests: [{ id: "s", chamber: "Senate" }] })] })));
  assert.match(text, /Kenya President \(indirect\) Not applicable \. Voters did not cast this vote themselves\./);
  assert.match(text, /Zambia Senate \(indirect\) Not applicable/);
  assert.doesNotMatch(text, /No turnout data|No separate turnout/);
});

test("a chamber whose members were appointed stands in the list and is counted as no vote", () => {
  const council = { id: "c", chamber: "Council", appointed: true as const };
  const text = words(page(model({ past: [past("Kenya", "2024-01-01"), past("Zambia", "2024-09-02", { appointed: true, contests: [council] }), past("Sri Lanka", "2023-06-15", { contests: [{ id: "l", chamber: "Assembly" }, council] })] })));
  assert.match(text, /Past elections[\s\S]*\b2 elections, newest first/);
  assert.match(text, /2 past elections and 1 appointment of a chamber/);
  assert.match(text, /2024 1 election and 1 appointment January 1 .*?September 2 Zambia Council Members appointed \. Nobody voted on this date\. 2023 1 election/);
  // Of two chambers filled on one day, one was voted for.
  assert.match(text, /Sri Lanka Legislature, two chambers No turnout data.*?Assembly No result by party.*?Council Members appointed/);
  assert.doesNotMatch(words(page(model({ past: [past("Kenya", "2024-01-01")] }))), /appointment/);
});

test("every past vote is in the page, the newest year open and the others folded", () => {
  const html = page(model({ past: [past("Kenya", "2024-01-01"), past("Zambia", "2020-01-01")] }));
  assert.match(html, /<details class="disclosure disclosure--row" open=""><summary><span class="disclosure__summary"><span class="politics-year">2024/);
  assert.match(html, /<details class="disclosure disclosure--row"><summary><span class="disclosure__summary"><span class="politics-year">2020/);
  assert.match(html, /href="\/country\/zambia"/);
  assert.match(words(html), /2 past elections/);
});

test("a full year shows its first votes and unfolds the rest in place", () => {
  const votes = Array.from({ length: 14 }, (_, i) => past("Kenya", `2024-01-${String(28 - i)}`));
  assert.match(words(page(model({ past: votes }))), /The other 2 in 2024 January 16 /);
});

test("an outage is not an empty record", () => {
  const text = words(page(null));
  assert.match(text, /temporarily unavailable\. This does not mean that there were no elections/);
  assert.doesNotMatch(text, /No past elections/);
});

test("the page says how many rows are held back, whose terms apply, and that seats are added up here", () => {
  const coverage = electionCoverage();
  const text = words(render(createElement(AboutElections, { coverage })));
  assert.ok(text.includes(`${coverage.quarantinedRows} rows are held back`));
  assert.match(text, /IPU Parline , CC BY-NC-SA 4\.0/);
  assert.match(text, /added up by Civica/);
});

test("the vote ahead names its office, and the calendar runs two years from the present month", () => {
  const both = [{ ...dated("Kenya", "2027-08-10", "August 10, 2027"), id: "p", votes: "Presidential election", branch: "executive" as const }, { ...dated("Zambia", "2027-08-10", "August 10, 2027"), id: "l" }];
  const html = render(createElement(VoteCalendar, { today: TODAY, model: model({ upcoming: [...both, dated("Sri Lanka", "2036-01-01", "January 1, 2036")] }) }));
  assert.match(words(html), /The next election with a known date is in Kenya, on August 10, 2027: presidential election/);
  const august = html.split('<li class="world-month"').find((cell) => cell.includes(">August</b>") && cell.includes(">2027<")) ?? "";
  assert.match(words(august), /2 elections 10 Kenya Presidential 10 Zambia Legislative/);
  // Every month from today's on, with a vote or without; one ten years out is in the table alone.
  const months = [...html.matchAll(/world-month__long">(\w+)<.*?world-month__year">(\d+)</g)].map(([, month, year]) => `${year} ${month}`);
  assert.equal(months.length, 24);
  assert.deepEqual([months[0], months.at(-1)], ["2026 December", "2028 November"]);
  assert.match(words(html), /1 more than two years away is only in the table/);
  assert.match(words(html), /Sri Lanka Legislative election January 1, 2036/);
});

test("two chambers of one day each show their own name, system, and seats, or say what is missing", () => {
  const contests = [
    { id: "low", chamber: "Congress", system: { label: "List PR", url: "https://data.ipu.org/low" }, results: [{ label: "Reds", seats: 7 }] },
    { id: "up", chamber: "Senate", system: { label: "Parallel (MMM)", url: "https://data.ipu.org/up" } },
  ];
  const text = words(page(model({ past: [past("Kenya", "2024-01-01", { contests })] })));
  assert.match(text, /Kenya Legislature, two chambers/);
  assert.match(text, /Congress, List PR Reds 7 Senate, Parallel \(MMM\) No result by party/);
});

test("a vote without a result points to the seats the country's page draws, and to nothing where it draws none", () => {
  const seated = page(model({ past: [past("Kenya", "2026-06-01", { contests: [{ id: "low", chamber: "Congress", seated: true }] }), past("Zambia", "2026-05-01", { contests: [{ id: "z", chamber: "Assembly" }] })] }));
  assert.deepEqual([...seated.matchAll(/href="([^"]+#legislature)"[^>]*>([^<]+)</g)].map(([, href, label]) => [href, label]), [["/country/kenya#legislature", "Its seats today"]]);
});

test("a turnout that belongs to another vote is not printed, and what is missing is said in plain words", () => {
  const text = words(page(model({ past: [past("Kenya", "2024-01-01", { turnoutElsewhere: true }), past("Zambia", "2024-01-01")] })));
  assert.match(text, /No separate turnout . The recorded turnout belongs to the vote for the other chamber/);
  assert.doesNotMatch(text, /pipeline|was expected/);
});
