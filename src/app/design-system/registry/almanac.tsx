import { Almanac } from "@/components/almanac/Almanac";
import { LongText, Unfold } from "@/components/almanac/Unfold";
import { AgeBars, AmountBars, PartsBar, YearRun } from "@/components/charts/inline";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import sample from "./almanac-sample.json";
import type { RegistryGroup } from "./types";

export const almanac: RegistryGroup = {
  id: "almanac",
  title: "The almanac",
  entries: [
    {
      name: "Almanac",
      file: "src/components/almanac/Almanac.tsx",
      purpose: "Everything the CIA World Factbook prints about one place, as something to move around in.",
      rule: "Give it the stored sections and the resolver's outcomes; it decides the rest by the same rules for every place. A subject opens with its few most telling figures. A run of years, male and female, the parts of a whole, and two chambers side by side each become one row; whatever does not fit a shape is printed as it is. Every value is printed exactly once, and a subject the Factbook leaves out is named.",
      examples: [
        {
          state: `The whole component, with a part of Uruguay. ${sample.from}`,
          wide: true,
          show: <Almanac place="Uruguay" sections={sample.sections} retrievedAt={CIA_FACTBOOK_RETRIEVED_AT} />,
        },
      ],
    },
    {
      name: "ThumbIndex",
      file: "src/components/almanac/ThumbIndex.tsx",
      purpose: "Subjects cut into the edge of a long page, like the tabs of a dictionary.",
      rule: "For reference pages far longer than a SectionNav can hold. Put it first inside a .thumb-indexed container. Rest on it to open the list, press to go, drag to scrub, or use the arrow keys. A phone shows a thin picture of it, so give the reader a sheet with the same links there. It stands beside the almanac above.",
      examples: [],
    },
    {
      name: "LongText",
      file: "src/components/almanac/Unfold.tsx",
      purpose: "Text that keeps two lines until a reader asks for the rest.",
      rule: "Only for text of more than about 150 characters, which is always longer than two lines. Whole without scripts and on paper, and opened by a search or a link that leads into it.",
      examples: [
        {
          state: "Closed until it is pressed",
          show: <LongText name="example">The harbour was chosen for its depth. A town grew around it within twenty years, and the road that joined it to the interior decided where every later town would stand, from the first market to the last railway halt.</LongText>,
        },
      ],
    },
    {
      name: "Unfold",
      file: "src/components/almanac/Unfold.tsx",
      purpose: "A part of a page that opens on request.",
      rule: "Say in the button, or in the line under it, what is inside. Use when=\"phone\" for parts that are open on a wide page.",
      examples: [
        {
          state: "A heading with a line about its contents",
          wide: true,
          show: (
            <div className="almanac-theme">
              <Unfold heading={4} closedLabel={<><span>Constitution and courts</span><span className="almanac-year">7 facts</span></>} about="Constitution, legal system, judicial branch">
                <p>The contents.</p>
              </Unfold>
            </div>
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
      rule: "Only when the parts are of one year and one whole; otherwise use AmountBars. What the source leaves out is drawn pale and named, without a number.",
      examples: [
        { state: "With a part the source leaves out", show: <PartsBar whole={100} rest="Partners not listed" parts={[{ name: "China", value: 21, text: "21%" }, { name: "Brazil", value: 17, text: "17%" }, { name: "Other", value: 8, text: "8%", other: true }]} /> },
      ],
    },
    {
      name: "AmountBars",
      file: "src/components/charts/inline/AmountBars.tsx",
      purpose: "Amounts under one another from a shared zero.",
      rule: "For a handful of values inside a row. Give 100 as the end for percentages. For a figure of its own, use BarList.",
      examples: [
        { state: "Percentages", show: <AmountBars max={100} rows={[{ name: "Male", value: 98.6, text: "98.6%" }, { name: "Female", value: 99.2, text: "99.2%" }]} /> },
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
  ],
};
