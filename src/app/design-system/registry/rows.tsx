import { BarCell } from "@/components/charts/distribution";
import { AgeBars, AmountBars, PartsBar, SeatMeter, SeatStrip, YearRun } from "@/components/charts/inline";
import { EventSteps, Sparkline } from "@/components/charts/time";
import { ChartArrival } from "@/components/charts";
import { DataTable } from "@/components/editorial/DataTable";
import { BILLS_STAGE_LABELS } from "@/lib/bills/coverage";
import { formatChartValue } from "@/lib/charts";

import { DATA, ruleOfLaw, WGI_RANGE, WgiSource } from "./chart-data";
import type { RegistryGroup } from "./types";

const WGI_FORMAT = { digits: 2 } as const;
const BY_ESTIMATE = [...ruleOfLaw].sort((a, b) => b.y2024.value - a.y2024.value);
const BY_AREA = [...DATA.southAmerica].sort((a, b) => b.area - a.area).slice(0, 5);

/** Drawings small enough to stand in a line of text, a cell, or a row. */
export const rows: RegistryGroup = {
  id: "rows",
  title: "Small figures",
  intro: "Drawings that fit in a line of text, a cell, or a row. Each prints every value it draws, so the words are its table, and the page names the publisher beside it.",
  entries: [
    {
      name: "Sparkline",
      file: "src/components/charts/time/Sparkline.tsx",
      purpose: "The shape of a long series, in a cell.",
      rule: "Beside the latest value, in a table whose rows share one publisher and one scale. All of them use the publisher's full range, so two can be compared. Put the table in a ChartArrival, so that they draw together.",
      examples: [
        {
          state: "In a table",
          wide: true,
          show: (
            <>
              <ChartArrival>
                <DataTable
                  caption="Rule of Law, 1996 to 2024"
                  captionHidden
                  rows={BY_ESTIMATE}
                  rowKey={({ slug }) => slug}
                  columns={[
                    { id: "country", label: "Country", cell: ({ name }) => name },
                    { id: "years", label: "Rule of Law, 1996 to 2024", cell: ({ years }) => <Sparkline label="Rule of Law" points={years} years={[1996, 2024]} range={WGI_RANGE} format={WGI_FORMAT} /> },
                    { id: "latest", label: "2024", numeric: true, cell: ({ y2024 }) => formatChartValue(y2024.value, WGI_FORMAT) },
                  ]}
                />
              </ChartArrival>
              <p>{WgiSource} Every line uses the publisher’s full scale, −2.5 to 2.5. The hairline is zero.</p>
            </>
          ),
        },
      ],
    },
    {
      name: "YearRun",
      file: "src/components/charts/inline/YearRun.tsx",
      purpose: "A few years of one measure, every value printed.",
      rule: "Up to about six years in a row or a cell. The height shows shape only, so never compare two of them; for that use IndicatorPanels. Years that do not follow each other are not joined.",
      examples: [
        { state: "Consecutive years", show: <YearRun points={[{ year: 2022, value: 7.9, text: "7.9%" }, { year: 2023, value: 8.4, text: "8.4%" }, { year: 2024, value: 8.5, text: "8.5%" }]} /> },
        { state: "A year is missing", show: <YearRun points={[{ year: 2020, value: 12, text: "$12bn" }, { year: 2021, value: 14, text: "$14bn" }, { year: 2024, value: 13, text: "$13bn" }]} /> },
      ],
    },
    {
      name: "PartsBar",
      file: "src/components/charts/inline/PartsBar.tsx",
      purpose: "The parts of one whole as a single bar, each named with its value.",
      rule: "Only when the parts are of one year and one whole; otherwise use AmountBars. Each color has one line: named parts past the eighth share the dark neutral, and parts nobody names the pale one. What the source leaves out is drawn pale and named, without a number.",
      examples: [
        { state: "With a part the source leaves out", show: <PartsBar whole={100} rest="Partners not listed" parts={[{ name: "China", value: 21, text: "21%" }, { name: "Brazil", value: 17, text: "17%" }, { name: "Other", value: 8, text: "8%", other: true }]} /> },
        { state: "More parts than colors", wide: true, show: <PartsBar whole={100} parts={[["Kikuyu", 17.1], ["Luhya", 14.3], ["Kalenjin", 13.4], ["Luo", 10.7], ["Kamba", 9.8], ["Somali", 5.8], ["Kisii", 5.7], ["Mijikenda", 5.2], ["Meru", 4.2], ["Maasai", 2.5], ["Turkana", 2.1], ["Non-Kenyan", 1], ["Other", 8.2]].map(([name, value]) => ({ name: String(name), value: Number(value), text: `${value}%`, other: name === "Other" }))} /> },
      ],
    },
    {
      name: "AmountBars",
      file: "src/components/charts/inline/AmountBars.tsx",
      purpose: "Amounts under one another from a shared zero.",
      rule: "For a handful of values inside a row. Give 100 as the end for percentages. For a figure of its own, use BarList.",
      examples: [
        { state: "Percentages", show: <AmountBars max={100} rows={[{ name: "Male", value: 98.6, text: "98.6%" }, { name: "Female", value: 99.2, text: "99.2%" }]} /> },
        { state: "stacked, for long names in a narrow column", show: <div className="ds-narrow"><AmountBars stacked max={100} rows={[{ name: "Household consumption expenditure", value: 66.8, text: "66.8%" }, { name: "Government consumption", value: 18.4, text: "18.4%" }]} /></div> },
        { state: "Some below zero", show: <AmountBars max={100} rows={[{ name: "Household consumption", value: 66.8, text: "66.8%" }, { name: "Imports", value: -22.9, text: "−22.9%" }]} /> },
      ],
    },
    {
      name: "AgeBars",
      file: "src/components/charts/inline/AgeBars.tsx",
      purpose: "People by age, men to the left and women to the right.",
      rule: "Counts on one scale, oldest first.",
      examples: [
        { state: "Three groups", show: <AgeBars groups={[{ name: "65 and over", share: "15.7%", male: 218242, female: 318855 }, { name: "15–64", share: "65.4%", male: 1112622, female: 1128418 }, { name: "0–14", share: "18.9%", male: 329268, female: 317925 }]} /> },
      ],
    },
    {
      name: "SeatMeter",
      file: "src/components/charts/inline/SeatMeter.tsx",
      purpose: "One party's seats in one chamber, against the line where a majority starts.",
      rule: "For a cell or a card. To show who holds the other seats, use SeatBar or SeatChart.",
      examples: [
        { state: "Short of a majority", show: <SeatMeter name="Representatives" held={48} total={99} /> },
        { state: "A majority", show: <SeatMeter name="Senate" held={16} total={31} color="var(--party-2)" /> },
        { state: "Too many seats without a party on record to say", show: <SeatMeter name="Assembly" held={17} total={80} open /> },
      ],
    },
    {
      name: "SeatStrip",
      file: "src/components/charts/inline/SeatStrip.tsx",
      purpose: "A whole chamber as one thin bar, largest party first, with the line where a majority starts.",
      rule: "Under words that name the largest party and its seats, in a list of countries. Only that party has a color. It names nobody else, so give the reader a way to the chamber itself. For a figure with names and counts, use SeatBar.",
      examples: [
        {
          state: "Under the largest party",
          show: (
            <>
              Green List, 62 of 150 seats
              <SeatStrip chamber={{ id: "sample", name: "Assembly", total: 150, parties: [{ id: "a", name: "Green List", seats: 62 }, { id: "b", name: "National Union", seats: 48 }, { id: "c", name: "Liberal Forum", seats: 25 }, { id: "d", name: "Others", seats: 10, remainder: true }] }} />
            </>
          ),
        },
      ],
    },
    {
      name: "BarCell",
      file: "src/components/charts/distribution/BarList.tsx",
      purpose: "A bar behind the number in a cell.",
      rule: "In a numeric column whose cells share one zero and one unit. With open the whole track shows, for a share of 100.",
      examples: [
        {
          state: "From zero, and open for a share",
          show: (
            <DataTable
              caption="Bars inside a table"
              captionHidden
              compact
              rows={BY_AREA}
              rowKey={({ slug }) => slug}
              columns={[
                { id: "country", label: "Country", cell: ({ name }) => name },
                { id: "area", label: "Total area, km²", cell: ({ area }) => <BarCell value={area} max={BY_AREA[0].area}>{area.toLocaleString("en-US")}</BarCell> },
                { id: "literacy", label: "Adults who can read", cell: ({ literacy }) => <BarCell value={literacy} max={100} open>{literacy.toFixed(1)}%</BarCell> },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "EventSteps",
      file: "src/components/charts/time/EventSteps.tsx",
      purpose: "How far something has come through a fixed order of stages.",
      rule: "Only when every item goes through the same stages in the same order. When the stage is not known, it says so and marks none.",
      examples: [
        { state: "Third of its stages", wide: true, show: <EventSteps steps={BILLS_STAGE_LABELS} current={2} label="Progress of an example bill" /> },
        { state: "The stage is not known", wide: true, show: <EventSteps steps={BILLS_STAGE_LABELS} current={null} label="Progress of another example bill" /> },
      ],
    },
  ],
};
