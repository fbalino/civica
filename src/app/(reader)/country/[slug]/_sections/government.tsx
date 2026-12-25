import Link from "next/link";
import type { ReactNode } from "react";

import { LongText, Unfold } from "@/components/almanac/Unfold";
import { GovernmentMap } from "./figures";
import { CountrySection } from "@/components/country/CountrySection";
import { NameList } from "@/components/country/NameList";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { SourceLine } from "@/components/sources/SourceNotes";
import { fieldOf } from "@/lib/country/factbook-government";
import type { CabinetPost, Holder } from "@/lib/country/leaders";
import { governmentFinding, type GovernmentReading } from "@/lib/country/powers";
import type { Cite } from "./notes";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Longer than two lines of the figure column. */
const LONG = 200;

/** A field of the Factbook in its own words, cut to two lines when it is long. */
function words(government: unknown, term: string, heading: string, field?: string): DefinitionRow[] {
  const text = fieldOf(government, heading, field);
  if (!text) return [];
  const own = capital(text);
  return [{ term, value: text.length > LONG ? <LongText name={term}>{own}</LongText> : own }];
}

/** Names beyond this many open on request. */
const FIRST_NAMES = 8;

export function governmentSection({ name, slug, government, reading, isOwnState, posts, cabinet, isRoster, rosterDate, isRosterOld }: {
  name: string;
  slug: string;
  government: unknown;
  reading: GovernmentReading;
  /** A territory's posts often belong to the state that runs it, so its powers are not drawn. */
  isOwnState: boolean;
  posts: readonly { role: string; holder: Holder }[];
  cabinet: readonly CabinetPost[];
  /** Some countries have their ministers from Wikidata and not from the roster. */
  isRoster: boolean;
  rosterDate: string | null;
  isRosterOld: boolean;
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
  const courts = [
    ...words(government, "Highest court", "Judicial branch", "highest court(s)"),
    ...words(government, "How judges are chosen", "Judicial branch", "judge selection and term of office"),
    ...words(government, "Courts below", "Judicial branch", "subordinate courts"),
  ];
  const constitution = [...words(government, "Constitution", "Constitution", "history"), ...words(government, "How it is changed", "Constitution", "amendment process")];
  const note = fieldOf(government, "Executive branch", "note");
  /** What a map of formal powers cannot show, such as where authority rests in practice. */
  const remark = note && !/^the president is (?:both )?(?:the )?(?:chief|head) of state\b[^.;]*$/i.test(note) ? capital(note.replace(/\n/g, " ")) : null;
  const people = cabinet.map(({ person, role }) => ({ name: person, role }));
  /** Where the Factbook has no section on the place, the officeholders on record still are. */
  const named = inWords.length > 0 ? [] : posts.map(({ role, holder }) => ({ term: role, value: [holder.person, holder.post].filter(Boolean).join(", ") }));
  const empty = !drawn && inWords.length + named.length === 0;
  const source = () => <SourceLine notes={cite("cia")} />;
  return (
    <CountrySection
      id="power"
      title="Government"
      more={cabinet.length > 0 ? <Link href={`/country/${slug}/civica-data#leaders`}>Leaders in detail</Link> : undefined}
      absent={empty ? <>No source on record describes a government for {name}.</> : undefined}
    >
      {drawn ? (
        <GovernmentMap
          beside
          title={governmentFinding(reading)}
          description={
            <>
              <p>A line is a power the CIA World Factbook states. Where its sentence says more than a line can, the box quotes it.</p>
              <p>Colour names a branch of government. A line takes the colour of the body that acts.</p>
            </>
          }
          bodies={reading.bodies}
          powers={reading.powers}
          source={<SourceLine notes={cite("cia", "wikidata")} />}
          notes={
            <>
              {remark ? <p>The Factbook adds: {remark}</p> : null}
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
          title="The cabinet"
          notes={
            <p>
              {people.length} {people.length === 1 ? "post" : "posts"}, besides the two highest{rosterDate ? `, as listed on ${rosterDate}` : ""}.
              {isRosterOld ? " The list is more than a year old, so recent changes may be missing." : null}
            </p>
          }
          source={<SourceLine notes={cite(isRoster ? "roster" : "wikidata")} />}
        >
          <NameList people={people.slice(0, FIRST_NAMES)} />
          {people.length > FIRST_NAMES ? (
            <Disclosure summary="The other posts" meta={people.length - FIRST_NAMES}>
              <NameList people={people.slice(FIRST_NAMES)} />
            </Disclosure>
          ) : null}
        </FigureSection>
      ) : null}
      {courts.length + constitution.length > 0 ? (
        <FigureSection
          title={constitution.length === 0 ? "Courts" : courts.length === 0 ? "Constitution" : "Courts and constitution"}
          notes={constitution.length > 0 ? <p><Link href={`/country/${slug}/constitution`}>The constitution’s own page</Link></p> : undefined}
          source={source()}
        >
          <Unfold when="phone" closedLabel="Read about them" openLabel="Fold them">
            <DefinitionRows rows={[...courts, ...constitution]} />
          </Unfold>
        </FigureSection>
      ) : null}
    </CountrySection>
  );
}
