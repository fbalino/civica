import { IntentLink } from "@/components/IntentLink";
import type { ReactNode } from "react";

import { LongText, Unfold } from "@/components/almanac/Unfold";
import { GovernmentMap } from "./figures";
import { CountrySection } from "@/components/country/CountrySection";
import { NameList } from "@/components/country/NameList";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { Note } from "@/components/editorial/Notice";
import { SourceLine } from "@/components/sources/SourceNotes";
import { readSection } from "@/lib/almanac/read";
import { fieldOf } from "@/lib/country/factbook-government";
import type { CabinetPost } from "@/lib/country/leaders";
import type { OtherPosts } from "@/lib/country/principals";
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

export function governmentSection({ name, slug, government, reading, remarks, isOwnState, leaders, cabinet, others, vacant, isUnsourced, isRoster, rosterDate, isRosterOld, rosterBefore }: {
  name: string;
  slug: string;
  government: unknown;
  reading: GovernmentReading;
  /** What a map of formal powers cannot show, in the Factbook's words. */
  remarks: readonly string[];
  /** A territory's posts often belong to the state that runs it, so its powers are not drawn. */
  isOwnState: boolean;
  /** The people in the two highest posts, drawn by `leadersFigure`. */
  leaders: ReactNode;
  cabinet: readonly CabinetPost[];
  /** Everybody else on record: a central bank, a court, senior officials. */
  others: readonly OtherPosts[];
  /** Posts that are on the list with nobody in them. */
  vacant: readonly string[];
  /** Some of the posts are older Civica records that cite nothing. */
  isUnsourced: boolean;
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
  const empty = !drawn && !leaders && inWords.length + people.length + others.length === 0;
  const more = people.length - FIRST_NAMES;
  const crowded = cabinet.flatMap(({ person, all }) => (all ? [{ name: person, role: all }] : []));
  const source = () => <SourceLine notes={cite("cia")} />;
  return (
    <CountrySection
      id="power"
      title="Government"
      absent={empty ? <>No source on record describes a government for {name}.</> : undefined}
    >
      {drawn ? (
        <GovernmentMap
          beside
          title={governmentFinding(reading)}
          description={<p>Formal lines of election, appointment, and approval connect the branches as reported by the CIA World Factbook.</p>}
          bodies={reading.bodies}
          powers={reading.powers}
          source={<SourceLine notes={cite("cia", "wikidata")} />}
          notes={
            reading.quotes.length > 0 || remarks.length > 0 ? (
              <>
                {reading.quotes.length > 0 ? <p>In the Factbook’s own words: {reading.quotes.map((quote) => `“${quote}.”`).join(" ")}</p> : null}
                {remarks.length > 0 ? <p>The Factbook, archived in January 2026, adds: {remarks.join(" ")}</p> : null}
              </>
            ) : undefined
          }
          about={
            <>
              <p>Each connector represents a formal power stated in the CIA World Factbook; where the text qualifies a relationship beyond what a diagram can encode, the relevant passage is quoted inside the box. Colors identify constitutional branches (electorate, executive, legislative, judicial), and each line takes the color of the acting body.</p>
              <p>This diagram reflects formal constitutional authority rather than informal political practice. Read the <a href="#government--executive-branch">full executive-branch text</a> in the Almanac.</p>
            </>
          }
        />
      ) : inWords.length > 0 ? (
        <FigureSection
          title="How it is governed"
          notes={<p>{isOwnState ? "Too few formal powers are stated to draw a map. Shown in the Factbook’s own words." : "In the words of the CIA World Factbook."}</p>}
          source={source()}
        >
          <DefinitionRows rows={inWords} />
        </FigureSection>
      ) : (
        <Note>The Factbook has no section on the government of {name}. These are the people on record.</Note>
      )}
      {leaders}
      {people.length + others.length > 0 ? (
        <FigureSection
          id={leaders ? undefined : "leaders"}
          title={people.length === 0 ? "Other posts on record" : people.length === 1 ? "Also in the government" : "Cabinet"}
          notes={
            <p>
              {people.length === 0 ? (rosterDate ? `As listed on ${rosterDate}.` : null) : isRoster ? `${people.length} ${people.length === 1 ? "person" : "people"}${rosterDate ? `, as listed on ${rosterDate}` : ""}.` : `${people.length} ${people.length === 1 ? "member" : "members"} on record in Wikidata. No full list is held.`}
              {isRosterOld ? " The list is more than a year old, so recent changes may be missing." : null}
              {rosterBefore ? ` ${rosterBefore}` : null}
              {isUnsourced ? " Some posts are older Civica records without a cited source." : null}
            </p>
          }
          source={
            <SourceLine
              notes={cite(isRoster ? "roster" : "wikidata")}
              about={
                people.length > 0 ? (
                  <p>
                    This roster excludes the head of state and head of government shown above.
                    {isRoster ? " The CIA World Leaders directory records current officeholders and titles, but it does not publish individual appointment dates." : " Wikidata coverage varies by country and does not represent a complete official cabinet list."}
                  </p>
                ) : undefined
              }
              aboutLabel="About this list"
            />
          }
        >
          {people.length > 0 ? <NameList people={people.slice(0, FIRST_NAMES)} /> : null}
          <div>
          {more > 0 ? (
            <Disclosure summary="The other members" meta={more}>
              <NameList people={people.slice(FIRST_NAMES)} />
            </Disclosure>
          ) : null}
          {crowded.length > 0 ? (
            <Disclosure summary="Everybody with more than two posts, in full" meta={crowded.length}>
              <NameList people={crowded} />
            </Disclosure>
          ) : null}
          {others.map(({ label, people: held }) => (
            <Disclosure key={label} summary={label} meta={held.length}>
              <NameList people={held} />
            </Disclosure>
          ))}
          {vacant.length > 0 ? (
            <Disclosure summary="Vacant, or with nobody on record" meta={vacant.length}>
              <p>{vacant.join("; ")}.</p>
            </Disclosure>
          ) : null}
          </div>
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
