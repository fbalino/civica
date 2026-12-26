import { IntentLink } from "@/components/IntentLink";
import { SeatMeter } from "@/components/charts/inline";
import { LocatorMap } from "@/components/charts/world";
import { AnswerStrip } from "@/components/country/AnswerStrip";
import { ClassMark } from "@/components/country/ClassMark";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { CountryFlag } from "@/components/CountryFlag";
import { CountryBand } from "@/components/country/CountryBand";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { chamberArt, seatArt } from "@/components/charts/power/band";
import { CountrySection } from "@/components/country/CountrySection";
import { NameList } from "@/components/country/NameList";
import { FigureSection } from "@/components/editorial/FigureSection";
import { CountryTabBar } from "@/components/country/CountryTabBar";
import { RegimeMeanings } from "@/components/country/RegimeMeanings";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import type { JurisdictionStatusLabel, JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { JURISDICTION_STATUS_SOURCES, JURISDICTION_STATUS_VERSION } from "@/lib/jurisdictions/status-taxonomy";
import { chamberAnswer } from "@/lib/country/chamber-answer";
import { regimeMark } from "@/lib/country/regime-mark";
import { AskCivicaDemo, LetterPickerDemo } from "./country-demos";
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
const SAMPLE_CABINET = [
  { name: "Ana Sample", role: "Vice President" },
  { name: "Leo Example", role: "Economy and Finance" },
  { name: "Mia Placeholder", role: "Public Health" },
  { name: "Tom Specimen", role: "Labour and Social Security" },
];
const FLAGGED = directory.rows.filter(({ slug }) => ["andorra", "aruba", "barbados", "bermuda"].includes(slug)).map(({ slug, name, iso2 }) => ({ slug, name, iso2 }));

const chamber = (name: string, total: number, green: number, union: number) => ({
  id: name,
  name,
  total,
  parties: [{ id: "green", name: "Green List", seats: green }, { id: "union", name: "National Union", seats: union }],
});
const CHAMBERS = chamberAnswer([chamber("Senate", 31, 16, 9), chamber("House", 99, 48, 29)])!;

const SPLIT = chamberAnswer([chamber("House", 99, 52, 40), chamber("Senate", 31, 9, 14)])!;

/** Invented chambers: the band draws them as the Legislature section would. */
const ASSEMBLY = chamberArt(
  [{ id: "assembly", name: "Assembly", total: 99, parties: [{ id: "green", name: "Green List", seats: 48 }, { id: "union", name: "National Union", seats: 29 }, { id: "coast", name: "Coast Party", seats: 17 }, { id: "rural", name: "Rural League", seats: 5 }] }],
  "assembly",
);
const COUNCIL = seatArt([{ seats: 150 }]);

const trail = (name: string) => [{ label: "Countries", href: "/country" }, { label: name }];
const note = (words: string, source: string) => (
  <>
    <a href="#CountryBand">{words}</a>
    <span>{source}</span>
  </>
);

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
  intro: "The parts of a page about one country, and the ways to find one. The page stays neutral: the one color is the small mark of the class a publisher gives.",
  entries: [
    {
      name: "CountryBand",
      file: "src/components/country/CountryBand.tsx",
      purpose: "The band across the top of a country page: its name very large, and its parliament behind it.",
      rule: "Only at the top of a country page, through CountryMasthead. The picture is data: the seats of the lower or only chamber, read by headerArt() in src/lib/country as the Legislature section reads them; gray where nobody holds a seat or its party is not shown; the country's outline where no number of seats is on record. The line at its top right says what the dots are and whose count it is. It is near black in both themes and dims the picture under the name, so the name reads over any color. The chambers here are invented.",
      examples: [
        { state: "A chamber with its parties", wide: true, show: <CountryBand nameAs="p" name="Ardenia" breadcrumbs={trail("Ardenia")} art={ASSEMBLY} note={note("Assembly: 99 seats, one dot each", "An invented source")} /> },
        { state: "A number of seats and no parties; a long name", wide: true, show: <CountryBand nameAs="p" name="Saint Vincent and the Grenadines" breadcrumbs={trail("Saint Vincent and the Grenadines")} art={COUNCIL} note={note("Consultative Council: 150 seats, one dot each", "An invented source")} /> },
        { state: "No number of seats: the outline", wide: true, show: <CountryBand nameAs="p" name="Ardenia" breadcrumbs={trail("Ardenia")} art={{ kind: "outline", iso3: "JPN" }} /> },
      ],
    },
    {
      name: "SeatPoster",
      file: "src/components/charts/power/SeatPoster.tsx",
      purpose: "Every seat of one chamber as a dot, very large.",
      rule: "Only inside CountryBand: it is a picture, with no names and no table, and the Legislature section below says what it shows. For a chart of a chamber use SeatChart.",
      examples: [{ state: "Seats in two colors and a gray rest. The chamber is invented", wide: true, show: <CountryBand nameAs="p" name="Belmora" breadcrumbs={trail("Belmora")} art={seatArt([{ seats: 30, color: "var(--party-1)" }, { seats: 12, color: "var(--party-2)" }, { seats: 18 }])} /> }],
    },
    {
      name: "CountryOutline",
      file: "src/components/charts/world/CountryOutline.tsx",
      purpose: "One country's shape from the world map, filling its box.",
      rule: "Only inside CountryBand, where no number of seats is on record. To say where a country lies, use LocatorMap.",
      examples: [{ state: "In the band", wide: true, show: <CountryBand nameAs="p" name="Ardenia" breadcrumbs={trail("Ardenia")} art={{ kind: "outline", iso3: "JPN" }} /> }],
    },
    {
      name: "CountryMasthead",
      file: "src/components/country/CountryMasthead.tsx",
      purpose: "The top of a country page: CountryBand, then its class, figures, and where it lies.",
      rule: "Only on country pages; every other page opens with PageHeader. Under the band the page is neutral: the one color is the small mark beside the class, and the class always names who gives it. Where nobody classes a place, the summary takes the line.",
      examples: [
        {
          state: "With everything. The chamber is invented",
          wide: true,
          show: (
            <CountryMasthead
              nameAs="p"
              name="Uruguay"
              breadcrumbs={trail("Uruguay")}
              art={ASSEMBLY}
              classed={{ ...regimeMark("Liberal Democracy")!, by: "V-Dem" }}
              summary="Presidential republic"
              locator={<LocatorMap iso3="URY" name="Uruguay" />}
            >
              {figures}
            </CountryMasthead>
          ),
        },
      ],
    },
    {
      name: "AnswerStrip",
      file: "src/components/country/AnswerStrip.tsx",
      purpose: "The four things a reader most often comes for, before anything else.",
      rule: "Directly under the masthead, always four, always in this order: who governs, the last transfer of power, who controls the legislature, the next national election. An answer Civica does not hold says so. Where a head of state and a head of government are two people, both are named at one size, the head of state first. That order holds in every card, table, chart and file (src/lib/country/post-order.ts). whoControls() in src/lib/country writes the third one. The people and parties here are invented.",
      examples: [
        {
          state: "All four",
          wide: true,
          show: (
            <AnswerStrip
              answers={[
                { question: "Who governs", answer: "Ana Sample", detail: "President, Green List. Head of state and head of government since March 1, 2025." },
                { question: "Last change at the top", answer: "March 1, 2025", detail: "From Luis Example of the National Union, after the 2024 election." },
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
          state: "Two people in the two highest posts, and a different leader in each chamber",
          wide: true,
          show: (
            <AnswerStrip
              answers={[
                { question: "Who governs", answer: "Leo Example", detail: "King. Head of state since June 4, 2001.", also: { answer: "Ana Sample", detail: "Prime Minister, Green List. Head of government since March 1, 2025." } },
                { question: "Last change at the top", answer: "March 1, 2025", detail: "Ana Sample became Prime Minister." },
                {
                  question: "Who controls the Parliament",
                  answer: SPLIT.headline,
                  figure: SPLIT.seats.map(({ id, party, held, total }) => <SeatMeter key={id} name={party} held={held} total={total} />),
                  detail: SPLIT.detail,
                },
                { question: "Next national election", answer: "2029", detail: "The year is an estimate from the length of the term." },
              ]}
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
                { question: "Last change at the top", answer: null },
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
      name: "RegimeMeanings",
      file: "src/components/country/RegimeMeanings.tsx",
      purpose: "One line for each of V-Dem's four classes.",
      rule: "Under every key that names the four classes. The words come from src/lib/country/regime-definitions.ts, which the source card, the country page, and the glossary read too.",
      examples: [{ state: "Folded, as under a key", show: <RegimeMeanings /> }],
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
          show: <CountryDirectory hrefPrefix="/design-system/country" classedBy="V-Dem" classedFor="2022" countries={SAMPLE_PLACES} />,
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
      rule: "Under the masthead, and then docked at the top edge. The name and the three pages stay in sight at every width. A long name takes two lines and turns only at a space; on a phone a page’s name turns first to make room for it. Each tab is a page with its own address, so this is links and not Tabs. On the first page the sections in COUNTRY_SECTIONS follow behind a rule, or in a line of their own on a narrow window, and only they slide. What a reader can do with the country, compare it or ask about it, stays at the end.",
      examples: [
        { state: "Nothing is current here, because this is not one of the three", wide: true, show: <CountryTabBar slug="uruguay" name="Uruguay" mark={{ color: "var(--class-lib)", round: true }} /> },
        { state: "A long name takes two lines", wide: true, show: <CountryTabBar slug="saint-vincent-and-the-grenadines" name="Saint Vincent and the Grenadines" /> },
      ],
    },
    {
      name: "AskCivica",
      file: "src/components/ask-civica/AskCivica.tsx",
      purpose: "Questions about one country, answered from what Civica has on record.",
      rule: "Once in the layout of a country's pages. dispatchCivicaAsk() in src/lib/shell/events.ts opens it from any button, with a question or without. It never opens by itself, and nothing of it is fetched before. What it may answer from is ASK_CIVICA_SCOPE; an offered question stays inside that.",
      examples: [{ state: "It opens in a Sheet and keeps the conversation in this browser. Answers here are real ones", show: <AskCivicaDemo /> }],
    },
    {
      name: "CountrySection",
      file: "src/components/country/CountrySection.tsx",
      purpose: "One part of a country's page, under a heavy rule and a large title.",
      rule: "Its id and its place in the strip come from COUNTRY_SECTIONS. Kit figures with `beside`, and FigureSection, go straight inside. Every country has every part: where there is nothing on record, pass `absent` and the part takes one line.",
      examples: [
        {
          state: "With a link to the rest",
          wide: true,
          show: (
            <CountrySection id="sample-government" title="Government" more={<IntentLink href="/country/uruguay/civica-data">Uruguay among all states</IntentLink>}>
              <FigureSection title="The cabinet" notes={<p>Four posts, besides the two highest.</p>}>
                <NameList people={SAMPLE_CABINET} />
              </FigureSection>
            </CountrySection>
          ),
        },
        {
          state: "Nothing on record, twice in a row",
          wide: true,
          show: (
            <>
              <CountrySection id="sample-legislature" title="Legislature" absent="No source on record names a legislature for the Avalon Isles." />
              <CountrySection id="sample-elections" title="Elections" absent="No source on record dates an election for the Avalon Isles." />
            </>
          ),
        },
      ],
    },
    {
      name: "NameList",
      file: "src/components/country/NameList.tsx",
      purpose: "People and the posts they hold.",
      rule: "For a cabinet or another list of posts, in the order of its source. About eight at first; the rest go in a Disclosure. For anything to compare or sort, use DataTable.",
      examples: [{ state: "In as many columns as fit", wide: true, show: <NameList people={SAMPLE_CABINET} /> }],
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
