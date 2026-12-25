import { SeatMeter } from "@/components/charts/inline";
import { BarList } from "@/components/charts/distribution";
import { incomeLayer, LocatorMap, StateTiles } from "@/components/charts/world";
import { AnswerStrip } from "@/components/country/AnswerStrip";
import { ClassMark } from "@/components/country/ClassMark";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Plate } from "@/components/Plate";
import directory from "@/lib/jurisdictions/directory.generated.json";
import type { JurisdictionStatusLabel } from "@/lib/jurisdictions/status-presentation";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { darkEngravingCaption, engravingCaption } from "@/lib/data/engraving-captions";
import { regimeMark } from "@/lib/country/regime-mark";
import fixtures from "../charts/sections/world-fixtures.json";
import { LetterPickerDemo } from "./country-demos";
import type { RegistryGroup } from "./types";

const STATES = directory.rows.flatMap(({ iso3, name, slug, statusType }) => (statusType === "sovereign_state" && iso3 ? [{ iso3, name, href: `/country/${slug}` }] : []));
/** Invented places, so that no country is given a class it does not have. */
const SAMPLE_PLACES = (
  [
    ["Ardenia", "Liberal Democracy"], ["Aurelia", "Electoral Autocracy"], ["Avalon Isles", null, "Dependency or territory"], ["Belmora", "Electoral Democracy"],
    ["Brisland", "Closed Autocracy"], ["Calder Islands", null, "Self-governing state in free association"], ["Corvia", "Liberal Democracy"], ["The Dunes", "Electoral Autocracy"],
    ["Eastmark", "Electoral Democracy"], ["Junipera", "Electoral Democracy"],
  ] as const
).map(([name, regime, status]) => ({ slug: `#${name}`, name, iso2: null, classed: regimeMark(regime), status: status ? ({ label: status } as JurisdictionStatusLabel) : undefined }));
const FLAGGED = directory.rows.filter(({ slug }) => ["andorra", "aruba", "barbados", "bermuda"].includes(slug)).map(({ slug, name, iso2 }) => ({ slug, name, iso2 }));

const chamber = (name: string, total: number, green: number, union: number) => ({
  id: name,
  name,
  total,
  parties: [{ id: "green", name: "Green List", seats: green }, { id: "union", name: "National Union", seats: union }],
});
const CHAMBERS = chamberAnswer([chamber("Senate", 31, 16, 9), chamber("House", 99, 48, 29)])!;

const SEATS = [
  { id: "a", label: "Green List", value: 62 },
  { id: "b", label: "National Union", value: 48 },
  { id: "c", label: "Liberal Forum", value: 25 },
  { id: "d", label: "Independents", value: 15 },
];

const plate = <Plate src="/engravings/countries/ury.webp" darkSrc="/engravings/countries/ury-dark.webp" caption={engravingCaption("ury")} darkCaption={darkEngravingCaption("ury")} />;
const figures = (
  <StatPairs>
    <StatPair label="Population" value="3,449,444" note="2025 est." />
    <StatPair label="Area" value="176,215 km²" />
    <StatPair label="GDP per person" value={null} />
  </StatPairs>
);

export const country: RegistryGroup = {
  id: "country-pages",
  title: "Country pages",
  entries: [
    {
      name: "CountryMasthead",
      file: "src/components/country/CountryMasthead.tsx",
      purpose: "The top of a country page: its name as large as the column allows, its class, where it lies, and its picture.",
      rule: "Only on country pages; every other page opens with PageHeader. The page stays neutral behind it. The one colour is the small mark beside the class, and the class always names who gives it. Where nobody classes a place, the summary takes the line.",
      examples: [
        {
          state: "A short name, with everything",
          wide: true,
          show: (
            <CountryMasthead
              nameAs="p"
              name="Uruguay"
              breadcrumbs={[{ label: "Countries", href: "/country" }, { label: "Uruguay" }]}
              classed={{ ...regimeMark("Liberal Democracy")!, by: "V-Dem" }}
              summary="Presidential republic"
              locator={<LocatorMap iso3="URY" name="Uruguay" />}
              plate={plate}
            >
              {figures}
            </CountryMasthead>
          ),
        },
        {
          state: "A long name, no class, no picture",
          wide: true,
          show: (
            <CountryMasthead
              nameAs="p"
              name="Saint Vincent and the Grenadines"
              breadcrumbs={[{ label: "Countries", href: "/country" }, { label: "Saint Vincent and the Grenadines" }]}
              summary="Parliamentary democracy under a constitutional monarchy"
              locator={<LocatorMap iso3="VCT" name="Saint Vincent and the Grenadines" />}
            />
          ),
        },
      ],
    },
    {
      name: "AnswerStrip",
      file: "src/components/country/AnswerStrip.tsx",
      purpose: "The four things a reader most often comes for, before anything else.",
      rule: "Directly under the masthead, always four, always in this order: who governs, the last transfer of power, who controls the legislature, the next national election. An answer Civica does not hold says so. chamberAnswer() in src/lib/country writes the third one. The people and parties here are invented.",
      examples: [
        {
          state: "All four",
          wide: true,
          show: (
            <AnswerStrip
              answers={[
                { question: "Who governs", answer: "Ana Sample", detail: "President, Green List. Head of state and head of government since March 1, 2025." },
                { question: "Last transfer of power", answer: "March 1, 2025", detail: "From Luis Example of the National Union, after the 2024 election." },
                {
                  question: "Who controls the General Assembly",
                  answer: CHAMBERS.headline,
                  figure: CHAMBERS.seats.map((seats) => <SeatMeter key={seats.id} {...seats} />),
                  detail: CHAMBERS.detail,
                },
                { question: "Next national election", answer: "October 28, 2029", detail: "President and both chambers on one day." },
              ]}
              source="Sources stand here, with SourceLine."
            />
          ),
        },
        {
          state: "A place without a legislature or a national election",
          wide: true,
          show: (
            <AnswerStrip
              answers={[
                { question: "Who governs", answer: "Sam Example", detail: "Administrator, appointed." },
                { question: "Last transfer of power", answer: null },
                { question: "Who controls the legislature", answer: null, absence: "No legislature" },
                { question: "Next national election", answer: null, absence: "No national elections" },
              ]}
            />
          ),
        },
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
      ],
    },
    {
      name: "StatPair",
      file: "src/components/country/StatPair.tsx",
      purpose: "A label over its figure.",
      rule: "Inside StatPairs, for up to about six figures that belong together. Pass a SourceCard as the value of a reconciled figure. A missing value is never dropped: it says so in its place.",
      examples: [{ state: "Present, with a note, and missing", wide: true, show: figures }],
    },
    {
      name: "LocatorMap",
      file: "src/components/charts/world/LocatorMap.tsx",
      purpose: "Where a country lies.",
      rule: "Beside a name, never for data: a WorldMap colours countries by value. A country too small to see is ringed.",
      examples: [
        { state: "In a continent", show: <div className="ds-narrow"><LocatorMap iso3="TCD" name="Chad" /></div> },
        { state: "Too small to see", show: <div className="ds-narrow"><LocatorMap iso3="MLT" name="Malta" /></div> },
        { state: "Across two continents", show: <div className="ds-narrow"><LocatorMap iso3="RUS" name="Russia" /></div> },
      ],
    },
    {
      name: "ClassMark",
      file: "src/components/country/ClassMark.tsx",
      purpose: "The small mark of a class beside words.",
      rule: "The words always say the class; the mark only repeats it. Round marks are the two classes V-Dem calls democracies, square ones the two it calls autocracies, and an open one means V-Dem gives no class. None is a verdict.",
      examples: [
        {
          state: "V-Dem's four classes, and none",
          wide: true,
          show: (
            <ul className="country-directory__key">
              {["Liberal Democracy", "Electoral Democracy", "Electoral Autocracy", "Closed Autocracy"].map((key) => {
                const mark = regimeMark(key)!;
                return <li key={key}><ClassMark color={mark.color} round={mark.round} /> {mark.label}</li>;
              })}
              <li><ClassMark color={null} /> Not classed</li>
            </ul>
          ),
        },
      ],
    },
    {
      name: "CountryDirectory",
      file: "src/components/country/CountryDirectory.tsx",
      purpose: "Countries from A to Z.",
      rule: "Every page that lists countries by name. The caller filters and says where a name leads. A status is printed only when it is not UN membership. On a phone the letters show one group at a time; a filtered list is shown whole.",
      examples: [
        {
          state: "With classes. These places are invented",
          wide: true,
          show: <CountryDirectory hrefPrefix="/design-system" classedBy="V-Dem" countries={SAMPLE_PLACES} />,
        },
        { state: "With flags, filtered", wide: true, show: <CountryDirectory hrefPrefix="/country" filtered countries={FLAGGED} /> },
      ],
    },
    {
      name: "LetterPicker",
      file: "src/components/country/LetterPicker.tsx",
      purpose: "The alphabet, each letter large enough for a finger.",
      rule: "Pass hrefFor to go down a page, or value and onChange to show one letter at a time. Letters with nothing under them stay in place.",
      examples: [{ state: "One letter at a time", wide: true, show: <LetterPickerDemo /> }],
    },
    {
      name: "StateTiles",
      file: "src/components/charts/world/StateTiles.tsx",
      purpose: "One tile for one sovereign state, whatever its size, on a map, by class, or from A to Z.",
      rule: "For a page about all states at once, where small ones matter as much as large ones. Use WorldMap to show where things are, and CountryDirectory when territories belong in the list. It takes the same layers as WorldMap.",
      examples: [
        {
          state: "By World Bank income group. On a phone it shows the world, one part of it, one class, or one letter",
          wide: true,
          show: (
            <StateTiles
              states={STATES}
              layers={[incomeLayer({ values: fixtures.incomeGroup.byIso3, source: `World Bank, ${fixtures.incomeGroup.release}. Civica counted the states in each group.` })]}
            >
              <p>One tile is one sovereign state, whatever its size.</p>
            </StateTiles>
          ),
        },
      ],
    },
    {
      name: "FigureSection",
      file: "src/components/editorial/FigureSection.tsx",
      purpose: "A finding and its notes beside the figure that shows it.",
      rule: "One finding for each section. The words stay in view while a long figure passes. Set wide for a map or a table that needs the whole page.",
      examples: [
        {
          state: "Beside",
          wide: true,
          show: (
            <FigureSection
              title="Two of the four samples hold most of the seats"
              notes={<><p>What to know before reading the figure.</p><p>Limits belong here too.</p></>}
              source="Invented figures."
            >
              <BarList title="Seats by party" description="Seats in an invented chamber of 150." source="Invented figures." measure="Seats" rowName="Party" headingLevel={4} rows={SEATS} />
            </FigureSection>
          ),
        },
        {
          state: "One kit figure, with beside",
          wide: true,
          show: <BarList beside title="Two of the four samples hold most of the seats" description="Seats in an invented chamber of 150." source="Invented figures." measure="Seats" rowName="Party" headingLevel={4} rows={SEATS} />,
        },
        { state: "Above, for a figure that needs the width", wide: true, show: <FigureSection wide title="The words stand over the figure" notes={<p>For maps and wide tables.</p>}><div className="ds-frame">The figure</div></FigureSection> },
      ],
    },
    {
      name: "SectionNav",
      file: "src/components/SectionNav.tsx",
      purpose: "The sections of a long page, in one strip that stays at the top edge.",
      rule: "One at most on a page, under its heading. It marks the section being read and keeps that link in view. The live one is at the top of this page. For the tabs of a country, which are pages of their own, use CountryTabBar.",
      examples: [],
    },
    {
      name: "Plate",
      file: "src/components/Plate.tsx",
      purpose: "Art, framed and captioned.",
      rule: "The only way art appears. Never behind words, and only where it shows something the page is about. The caption always says that the picture is AI-assisted and links to the imagery policy.",
      examples: [
        { state: "With a caption", show: plate },
        { state: "Without one, the disclosure stays", show: <Plate src="/hero-art/pages/home-governance-evidence.webp" darkSrc="/hero-art/pages/home-governance-evidence-dark.webp" /> },
      ],
    },
  ],
};
