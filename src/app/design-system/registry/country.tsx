import { SeatMeter } from "@/components/charts/inline";
import { LocatorMap } from "@/components/charts/world";
import { AnswerStrip } from "@/components/country/AnswerStrip";
import { ClassMark } from "@/components/country/ClassMark";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { CountryFlag } from "@/components/CountryFlag";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { CountryTabBar } from "@/components/country/CountryTabBar";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { Plate } from "@/components/Plate";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import type { JurisdictionStatusLabel, JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { JURISDICTION_STATUS_SOURCES, JURISDICTION_STATUS_VERSION } from "@/lib/jurisdictions/status-taxonomy";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { darkEngravingCaption, engravingCaption } from "@/lib/data/engraving-captions";
import { regimeMark } from "@/lib/country/regime-mark";
import { LetterPickerDemo } from "./country-demos";
import type { RegistryGroup } from "./types";

/** Invented places, so that no country is given a class it does not have. */
const SAMPLE_PLACES = (
  [
    ["Ardenia", "Liberal Democracy"], ["Aurelia", "Electoral Autocracy"], ["Avalon Isles", null, "Dependency or territory"], ["Belmora", "Electoral Democracy"],
    ["Brisland", "Closed Autocracy"], ["Calder Islands", null, "Self-governing state in free association"], ["Corvia", "Liberal Democracy"], ["The Dunes", "Electoral Autocracy"],
    ["Eastmark", "Electoral Democracy"], ["Junipera", "Electoral Democracy"],
  ] as const
).map(([name, regime, status]) => ({ slug: `#${name}`, name, iso2: null, classed: regimeMark(regime), status: status ? ({ label: status } as JurisdictionStatusLabel) : undefined }));
const AVALON: JurisdictionStatusPresentation = {
  version: JURISDICTION_STATUS_VERSION,
  type: "dependency_or_territory",
  label: "Dependency or territory",
  note: "The Avalon Isles are invented. Here stands what the place is and how it relates to the state that administers it.",
  reviewedAt: "2026-07-10",
  administeringJurisdictionIso3: null,
  disputed: false,
  includeInSovereignStateCounts: false,
  sources: [{ id: "un_member_states", label: JURISDICTION_STATUS_SOURCES.un_member_states.label, url: JURISDICTION_STATUS_SOURCES.un_member_states.url }],
};
const FLAGGED = directory.rows.filter(({ slug }) => ["andorra", "aruba", "barbados", "bermuda"].includes(slug)).map(({ slug, name, iso2 }) => ({ slug, name, iso2 }));

const chamber = (name: string, total: number, green: number, union: number) => ({
  id: name,
  name,
  total,
  parties: [{ id: "green", name: "Green List", seats: green }, { id: "union", name: "National Union", seats: union }],
});
const CHAMBERS = chamberAnswer([chamber("Senate", 31, 16, 9), chamber("House", 99, 48, 29)])!;

const plate = <Plate src="/engravings/countries/ury.webp" darkSrc="/engravings/countries/ury-dark.webp" caption={engravingCaption("ury")} darkCaption={darkEngravingCaption("ury")} />;
const figures = (
  <StatPairs>
    <StatPair label="Population" value="3,449,444" note="2025 est." />
    <StatPair label="Area" value="176,215 km²" />
    <StatPair label="GDP per person" value={null} />
  </StatPairs>
);

export const country: RegistryGroup = {
  id: "country",
  title: "Country pages",
  intro: "The parts of a page about one country, and the ways to find one. The page stays neutral: the one colour is the small mark of the class a publisher gives.",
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
      name: "StatPair",
      covers: ["StatPairs"],
      file: "src/components/country/StatPair.tsx",
      purpose: "A label over its figure.",
      rule: "Inside StatPairs, for up to about six figures that belong together. Pass a SourceCard as the value of a reconciled figure. A missing value is never dropped: it says so in its place.",
      examples: [{ state: "Present, with a note, and missing", wide: true, show: figures }],
    },
    {
      name: "ClassMark",
      file: "src/components/country/ClassMark.tsx",
      purpose: "The small mark of a class beside words.",
      rule: "The words always say the class; the mark only repeats it. Round marks are the two classes V-Dem calls democracies, square ones the two it calls autocracies, and an open diamond means that no class is on record. None is a verdict.",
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
              <li><ClassMark color={null} /> No class on record</li>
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
          show: <CountryDirectory hrefPrefix="/design-system/country" classedBy="V-Dem" countries={SAMPLE_PLACES} />,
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
      name: "CountryTabBar",
      file: "src/components/country/CountryTabBar.tsx",
      purpose: "The three pages of a country.",
      rule: "Under the masthead, and then docked at the top edge, so a long page keeps its name. Each tab is a page with its own address, so this is links and not Tabs.",
      examples: [{ state: "Nothing is current here, because this is not one of the three", wide: true, show: <CountryTabBar slug="uruguay" name="Uruguay" mark={{ color: "var(--class-lib)", round: true }} /> }],
    },
    {
      name: "CountryFlag",
      file: "src/components/CountryFlag.tsx",
      purpose: "A country's flag.",
      rule: "Beside the name, in lists where a flag is found faster than a word. It never stands in for the name.",
      examples: [
        {
          state: "Beside a name; a place without one keeps its room",
          show: (
            <div className="ds-row">
              <CountryFlag iso2="UY" size={24} /> Uruguay
              <CountryFlag iso2="JP" size={24} /> Japan
              <CountryFlag iso2={null} size={24} /> Ardenia
            </div>
          ),
        },
      ],
    },
    {
      name: "JurisdictionStatusDisclosure",
      file: "src/components/jurisdiction/JurisdictionStatusDisclosure.tsx",
      purpose: "What kind of place this is, and who says so.",
      rule: "Wherever a place that is not a sovereign state is shown beside ones that are. The words come from the jurisdiction-status contract and are never written by hand.",
      examples: [{ state: "Press for the scope and its sources", show: <JurisdictionStatusDisclosure status={AVALON} /> }],
    },
  ],
};
