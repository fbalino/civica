import "@/components/charts/ignore-css";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import postcss from "postcss";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { electionCoverage } from "@/lib/elections/page-model";
import ElectionsClient from "./ElectionsClient";

type Props = ComponentProps<typeof ElectionsClient>;
type Model = NonNullable<Props["elections"]>;
type Upcoming = Model["upcoming"][number];
type Past = Model["past"][number];

const NAMES = ["Kenya", "Zambia", "Sri Lanka"];

const item = (name: string, date: string) => ({
  id: `${name}-${date}`,
  country: NAMES.indexOf(name),
  type: "legislative",
  date,
  source: null,
});

const dated = (name: string, date: string): Upcoming => ({
  ...item(name, date),
  projected: false,
  status: "tentative",
});

const past = (name: string, date: string, results: Past["results"] = []): Past => ({
  ...item(name, date),
  system: null,
  turnout: null,
  results,
  related: [],
});

const router = {} as NonNullable<ComponentProps<typeof AppRouterContext>["value"]>;

const render = (elections: Partial<Model>) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router },
      createElement(ElectionsClient, {
        elections: {
          countries: NAMES.map((name) => ({
            slug: name.toLowerCase(),
            name,
            iso2: null,
            continent: null,
          })),
          sources: [],
          upcoming: [],
          datePassed: [],
          lapsedEstimates: 0,
          past: [],
          ...elections,
        },
        coverage: electionCoverage(),
        countryCoverage: {},
      }),
    ),
  );

const section = (markup: string, heading: string) => {
  const start = markup.indexOf(`>${heading}</h2>`);
  assert.notEqual(start, -1, `missing section: ${heading}`);
  return markup.slice(start, markup.indexOf("</section>", start));
};

test("an election whose date has gone by is never listed as a future date", () => {
  const markup = render({
    upcoming: [dated("Kenya", "2027-08-10")],
    datePassed: [dated("Zambia", "2026-08-13")],
  });
  const passed = section(markup, "Date passed, result not yet recorded");
  assert.match(passed, /Zambia/);
  assert.match(passed, /August 13, 2026/);
  assert.doesNotMatch(passed, /Tentative source date/);
  const ahead = section(markup, "Dates still ahead and due-date projections");
  assert.match(ahead, /Kenya/);
  assert.match(ahead, /Tentative source date/);
  assert.doesNotMatch(ahead, /Zambia/);
});

test("estimates whose year has ended are counted, not listed as past elections", () => {
  const markup = render({ lapsedEstimates: 3 });
  assert.match(
    markup,
    /3 term-length estimates are left out because their year has ended and Civica has no newer date\./,
  );
  assert.doesNotMatch(markup, />Date passed, result not yet recorded<\/h2>/);
});

test("result rows show whole party names and count one seat as one seat", () => {
  const partyName = "National People's Power Alliance of the Island Republic";
  const markup = render({
    past: [
      past("Sri Lanka", "2024-11-14", [
        { label: partyName, color: "", votesPercent: null, seats: 159 },
        { label: "Labour Party", color: "", votesPercent: null, seats: 1 },
      ]),
    ],
  });
  assert.ok(markup.includes(`>${partyName.replaceAll("'", "&#x27;")}</span>`));
  assert.match(markup, />159 seats</);
  assert.match(markup, />1 seat</);
  assert.doesNotMatch(markup, /vote-share measure/);

  const name: Record<string, string> = {};
  postcss
    .parse(readFileSync("src/app/styles/routes/elections.css", "utf8"))
    .walkRules(".elections-result__name", (rule) => {
      rule.walkDecls((decl) => { name[decl.prop] = decl.value; });
    });
  assert.equal(name["overflow-wrap"], "anywhere");
  assert.equal(name["text-overflow"], undefined);
  assert.equal(name["white-space"], undefined);
});

test("the timeline counts past elections, not the whole record", () => {
  const events = ["2020-01-01", "2024-01-01"].map((date) =>
    past("Kenya", date),
  );
  assert.match(render({ past: events }), /<span>2 past elections<\/span>/);
  assert.match(render({ past: events.slice(1) }), /<span>1 past election<\/span>/);
});
