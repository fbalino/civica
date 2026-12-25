import assert from "node:assert/strict";
import test from "node:test";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import ElectionsClient from "./ElectionsClient";

type Props = ComponentProps<typeof ElectionsClient>;
type Row = Props["upcoming"][number];

function row(
  name: string,
  electionDate: string,
  temporalClass: NonNullable<Row["audit"]>["temporalClass"],
): Row {
  return {
    election: {
      id: `${name}-${electionDate}`,
      electionDate,
      electionType: "legislative",
      electionName: `${name} election`,
      electoralSystem: null,
      turnoutPercent: null,
      dateConfidence: null,
    },
    jurisdiction: {
      slug: name.toLowerCase(),
      name,
      iso2: "LK",
      continent: "Asia",
      status: {} as Row["jurisdiction"]["status"],
    },
    audit: {
      dateBasis: "source_confirmed",
      temporalClass,
      sourceEventStatus: "tentative",
      evidence: { sourceId: null, retrievedAt: null, rightsReview: "verified" },
      fieldEvidence: { turnout: null, results: null },
    },
  };
}

const router = {} as NonNullable<ComponentProps<typeof AppRouterContext>["value"]>;

const render = (props: Partial<Props>) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router },
      createElement(ElectionsClient, {
        upcoming: [],
        datePassed: [],
        lapsedEstimates: 0,
        recent: [],
        stats: null,
        coverage: null,
        countryOptions: [],
        countryCoverage: {},
        upcomingDataAvailable: true,
        historicalDataAvailable: true,
        ...props,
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
    upcoming: [row("Kenya", "2027-08-10", "source_dated_upcoming")],
    datePassed: [row("Zambia", "2026-08-13", "source_dated_upcoming")],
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
    recent: [
      {
        ...row("Sri Lanka", "2024-11-14", "historical"),
        results: [
          { partyName, partyColor: null, candidateName: null, votesPercent: null, seatsWon: 159, isWinner: true },
          { partyName: "Labour Party", partyColor: null, candidateName: null, votesPercent: null, seatsWon: 1, isWinner: false },
        ],
      } as Row,
    ],
  });
  assert.ok(markup.includes(`>${partyName.replaceAll("'", "&#x27;")}</span>`));
  assert.doesNotMatch(markup, /text-overflow:ellipsis/);
  assert.match(markup, />159 seats</);
  assert.match(markup, />1 seat</);
  assert.doesNotMatch(markup, /vote-share measure/);
});

test("the timeline counts past elections, not the whole record", () => {
  const recent = ["2020-01-01", "2024-01-01"].map((date) =>
    row("Kenya", date, "historical"),
  );
  assert.match(render({ recent }), /<span>2 past elections<\/span>/);
  assert.match(render({ recent: recent.slice(1) }), /<span>1 past election<\/span>/);
});
