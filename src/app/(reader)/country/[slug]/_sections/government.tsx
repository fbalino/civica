import { IntentLink } from "@/components/IntentLink";
import type { ReactNode } from "react";

import { LongText, Unfold } from "@/components/almanac/Unfold";
import { GovernmentMap } from "./figures";
import { CountrySection } from "@/components/country/CountrySection";
import { NameList } from "@/components/country/NameList";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceLine } from "@/components/sources/SourceNotes";
import { readSection } from "@/lib/almanac/read";
import { fieldOf } from "@/lib/country/factbook-government";
import type { CabinetPost, Holder } from "@/lib/country/leaders";
import { governmentFinding, type GovernmentReading } from "@/lib/country/powers";
import { capital } from "@/lib/text/case";
import type { Cite } from "./notes";

/** Shorter than two lines of the column on any screen. What is longer measures itself. */
const LONG = 90;

/** A field of the Factbook in its own words, cut to two lines when it is long. */
function words(government: unknown, term: string, heading: string, field?: string): DefinitionRow[] {
  const text = fieldOf(government, heading, field);
  if (!text) return [];
  return [{ term, value: longText(term, capital(text)) }];
}
const longText = (term: string, text: string): ReactNode => (text.length > LONG ? <LongText name={term}>{text}</LongText> : text);

/** Where the page prints the Factbook on courts and the constitution. The Almanac points here instead of repeating it. */
export const COURTS_ID = "courts-and-constitution";

/** The two headings of the Factbook this section prints whole, and what it calls their fields. */
const HEADINGS = ["judicial branch", "constitution"] as const;
const HERE: Readonly<Record<string, string>> = {
  "highest court(s)": "Highest court",
  "judge selection and term of office": "How judges are chosen",
  "subordinate courts": "Courts below",
  history: "Constitution",
  "amendment process": "How it is changed",
};
/** Those fields first and in that order, then whatever else the source prints there. */
const placeOf = (field: string) => (Object.keys(HERE).indexOf(field.toLowerCase()) + 1 || 99);
const printedHere = (government: unknown) => {
  const entries = readSection("government", government);
  return HEADINGS.map((heading) => entries.find(({ name }) => name === heading) ?? { id: "", leaves: [] });
};
/** Their ids in the Almanac, which does not print them again. */
export const printedAbove = (government: unknown): string[] => printedHere(government).map(({ id }) => id).filter(Boolean);

/** Names beyond this many open on request. */
const FIRST_NAMES = 8;

export function governmentSection({ name, slug, government, reading, remarks, isOwnState, posts, cabinet, isRoster, rosterDate, isRosterOld, rosterBefore }: {
  name: string;
  slug: string;
  government: unknown;
  reading: GovernmentReading;
  /** What a map of formal powers cannot show, in the Factbook's words. */
  remarks: readonly string[];
  /** A territory's posts often belong to the state that runs it, so its powers are not drawn. */
  isOwnState: boolean;
  posts: readonly { role: string; holder: Holder }[];
  cabinet: readonly CabinetPost[];
  /** Some countries have their ministers from Wikidata and not from the roster. */
  isRoster: boolean;
  rosterDate: string | null;
  isRosterOld: boolean;
  /** That the list is older than the head of government, in a sentence. */
  rosterBefore: string | null;
}, cite: Cite): ReactNode {
  const drawn = isOwnState && reading.powers.length > 1;
  const inWords = [
    ...words(government, "Form of government", "Government type"),
    ...words(government, "Dependency status", "Dependency status"),
    ...words(government, "Head of state", "Executive branch", "chief of state"),
    ...words(government, "Head of government", "Executive branch", "head of government"),
    ...words(government, "How they take office", "Executive branch", "election/appointment process"),
    ...words(government, "Cabinet", "Executive branch", "cabinet"),
    ...words(government, "Legal status", "Legal system"),
  ];
  const [courts, constitution] = printedHere(government).map(({ leaves }) => leaves.toSorted((a, b) => placeOf(a.field) - placeOf(b.field)).map(({ id, field, text }): DefinitionRow => ({ key: id, term: HERE[field.toLowerCase()] ?? (field ? capital(field) : "Text"), value: longText(HERE[field.toLowerCase()] ?? field, capital(text)) })));
  const people = cabinet.map(({ person, role }) => ({ name: person, role }));
  /** Where the Factbook has no section on the place, the officeholders on record still are. */
  const named = inWords.length > 0 ? [] : posts.map(({ role, holder }) => ({ term: role, value: [holder.person, holder.post].filter(Boolean).join(", ") }));
  const empty = !drawn && inWords.length + named.length === 0;
  const source = () => <SourceLine notes={cite("cia")} />;
  return (
    <CountrySection
      id="power"
      title="Government"
      more={cabinet.length > 0 ? <IntentLink href={`/country/${slug}/civica-data#leaders`}>Leaders in detail</IntentLink> : undefined}
      absent={empty ? <>No source on record describes a government for {name}.</> : undefined}
    >
      {drawn ? (
        <GovernmentMap
          beside
          title={governmentFinding(reading)}
          description={
            <>
              <p>A line is a power the CIA World Factbook states. Where its sentence says more than a line can, the box quotes it.</p>
              <p>Color names a branch of government. A line takes the color of the body that acts.</p>
            </>
          }
          bodies={reading.bodies}
          powers={reading.powers}
          source={<SourceLine notes={cite("cia", "wikidata")} />}
          notes={
            <>
              {reading.quotes.length > 0 ? <p>What no line can show, in the Factbook’s own words: {reading.quotes.map((quote) => `“${quote}.”`).join(" ")}</p> : null}
              {remarks.length > 0 ? <p>The Factbook, archived in January 2026, adds: {remarks.join(" ")}</p> : null}
              <p><a href="#government--executive-branch">Its full text on the executive</a> is in the Almanac.</p>
            </>
          }
        />
      ) : inWords.length > 0 ? (
        <FigureSection
          title="How it is governed"
          notes={<p>{isOwnState ? "The source states too few powers to draw a map of them. These are its own words." : "In the words of the CIA World Factbook."}</p>}
          source={source()}
        >
          <DefinitionRows rows={inWords} />
        </FigureSection>
      ) : named.length > 0 ? (
        <FigureSection title="Who holds office" notes={<p>The Factbook has no section on the government of {name}.</p>} source={<SourceLine notes={cite("wikidata")} />}>
          <DefinitionRows rows={named} />
        </FigureSection>
      ) : null}
      {people.length > 0 ? (
        <FigureSection
          title={people.length === 1 ? "Also in the government" : "The cabinet"}
          notes={
            <p>
              {isRoster ? `${people.length} ${people.length === 1 ? "person" : "people"}, besides the two highest posts${rosterDate ? `, as listed on ${rosterDate}` : ""}.` : `${people.length === 1 ? "The one member" : `The ${people.length} members`} Wikidata has on record, besides the two highest posts. No full list is held.`}
              {isRosterOld ? " The list is more than a year old, so recent changes may be missing." : null}
              {rosterBefore ? ` ${rosterBefore}` : null}
            </p>
          }
          source={<SourceLine notes={cite(isRoster ? "roster" : "wikidata")} />}
        >
          <NameList people={people.slice(0, FIRST_NAMES)} />
          {people.length > FIRST_NAMES ? (
            <Disclosure summary="The other members" meta={people.length - FIRST_NAMES}>
              <NameList people={people.slice(FIRST_NAMES)} />
            </Disclosure>
          ) : null}
        </FigureSection>
      ) : null}
      {courts.length + constitution.length > 0 ? (
        <FigureSection
          id={COURTS_ID}
          title={constitution.length === 0 ? "Courts" : courts.length === 0 ? "Constitution" : "Courts and constitution"}
          notes={constitution.length > 0 ? <p><IntentLink href={`/country/${slug}/constitution`}>The constitution’s own page</IntentLink></p> : undefined}
          source={source()}
        >
          <Unfold when="narrow" closedLabel="Read about them" openLabel="Fold them">
            <DefinitionRows rows={[...courts, ...constitution]} />
          </Unfold>
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
