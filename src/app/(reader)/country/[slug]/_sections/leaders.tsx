import { Fragment, type ReactNode } from "react";

import { IntentLink } from "@/components/IntentLink";
import { FigureSection } from "@/components/editorial/FigureSection";
import { LeaderPortrait } from "@/components/factbook/LeaderPortrait";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import { TenureTimeline } from "./figures";
import { tenureFinding } from "@/lib/country/data-findings";
import { writtenDate } from "@/lib/country/dates";
import type { Principal } from "@/lib/country/principals";
import { chairInWords, ciaNames, contestedInWords, POST_WORDS, postsFinding, type TopPost, type TopPosts } from "@/lib/country/top-posts";
import { formatPublicDate } from "@/lib/i18n/presentation";
import type { PersonMedia } from "@/lib/factbook/leader-branches";
import type { Cite, PublisherKey } from "./notes";

/** "Photo: name, license, Wikimedia Commons", as much of it as is on record. */
const creditOf = ({ photoUrl, photoCredit, photoLicense }: PersonMedia) =>
  photoUrl ? `Photo: ${[photoCredit === "Wikimedia Commons" ? null : photoCredit, photoLicense, "Wikimedia Commons"].filter(Boolean).join(", ")}` : null;

/** What there is of these, one to a line. */
const lines = (...said: readonly (string | null | undefined)[]): ReactNode => {
  const [first, ...rest] = said.filter(Boolean);
  return first ? <>{first}{rest.map((line) => <Fragment key={line}><br />{line}</Fragment>)}</> : undefined;
};

/**
 * The people in the two highest posts, with their faces. Two or more with a
 * first day each are drawn on one line of time; one alone has nothing to be
 * compared with, so the day is written beside the name.
 */
export function leadersFigure({ slug, principals, posts, readOn }: {
  slug: string;
  principals: readonly Principal[];
  posts: TopPosts;
  /** The day this country's officeholders were last read, "2026-12-08". Time in office is counted to it. */
  readOn: string | null;
}, cite: Cite): ReactNode {
  if (principals.length === 0) return null;
  const held = Object.values(posts).filter((post) => post !== null);
  const sources = new Set<PublisherKey>(held.flatMap(({ source, datedBy, other, body, contested, instead, refuted, chair, also }) => [source, datedBy, ...(other ? [other.source] : []), ...(body ? (["wikidata"] as const) : []), ...(refuted ? (["wikidata", "roster"] as const) : []), ...(contested || instead || chair || also ? (["cia"] as const) : [])]));
  if (principals.some(({ result }) => result)) sources.add("cia");
  const byCia = cite(...(["cia", "roster"] as const).filter((key) => sources.has(key)));
  const named = ciaNames(posts);
  const contested = (Object.keys(posts) as TopPost[]).flatMap((type) => (posts[type] && contestedInWords(posts[type], POST_WORDS[type])) ?? []);
  const chairs = held.flatMap(({ chair }) => (chair ? [chairInWords(chair)] : []));
  const differ = named.filter(({ type }) => !posts[type]?.body && !posts[type]?.refuted);
  const dated = principals.flatMap(({ name, since }) => (since ? [{ name, start: since }] : []));
  // Two people for one post are no pair to compare: each is in office by one source alone.
  const isTimed = principals.length > 1 && !principals.some((person) => person.named) && dated.length === principals.length;
  const title = (isTimed && differ.length === 0 ? tenureFinding(dated) : null) ?? postsFinding(posts) ?? principals[0].office;
  const about = (
    <>
      {named.length + contested.length + chairs.length > 0 ? <p>{[...new Set([...named.map(({ words }) => words), ...contested, ...chairs])].join(" ")}<SourceMark notes={byCia} /></p> : null}
      <p>
        <IntentLink href="/leaders">World leaders</IntentLink> ·{" "}
        <a href={`/api/countries/${encodeURIComponent(slug)}/leaders`} download>Everybody on record, current and former, as JSON</a>
      </p>
    </>
  );
  const portraitNote = <p>Portraits are sourced from Wikimedia Commons and displayed only when a verified free licence is on record.</p>;
  const timelineAbout = (
    <>
      <p>Each bar runs from the recorded start date in office to the date Civica last retrieved this country’s officeholder records, so tenure length reflects the data vintage rather than today’s clock.</p>
      {portraitNote}
    </>
  );
  const citedSources = cite(...sources);
  const portrait = ({ name, office, media }: Principal) => <LeaderPortrait photoFile={media.photoUrl} personName={name} office={office} credit={creditOf(media)} />;
  const born = ({ media }: Principal) => (media.dateOfBirth ? `Born ${formatPublicDate(media.dateOfBirth, "long")}` : null);
  if (isTimed && readOn) {
    return (
      <TenureTimeline
        id="leaders"
        beside
        title={title}
        description={about}
        about={timelineAbout}
        people={principals.map((person) => ({
          id: person.name,
          name: person.name,
          office: person.office,
          start: person.since,
          portrait: portrait(person),
          more: lines(person.party ?? person.result, person.also, born(person)),
        }))}
        asOf={readOn}
        order="given"
        source={<SourceLine notes={citedSources} />}
      />
    );
  }
  return (
    <FigureSection id="leaders" title={title} notes={about} source={<SourceLine notes={citedSources} about={portraitNote} aboutLabel="About these portraits" />}>
      <ul className="lead-principals">
        {principals.map((person) => (
          <li key={person.name}>
            {portrait(person)}
            <div>
              <h4>{person.name}</h4>
              <p>{person.office}</p>
              {person.named ? <p>Named by {person.named.by === "cia" ? "the CIA" : "Wikidata"} as {person.named.as}</p> : null}
              {person.party ?? person.result ? <p>{person.party ?? person.result}</p> : null}
              <p>{person.since ? `In office since ${writtenDate(person.since)}` : held.some((post) => post.contested && person.name.startsWith(post.holder.person)) ? "The sources disagree on the start date" : "No start date on record"}</p>
              {person.also ? <p>{person.also}</p> : null}
              {born(person) ? <p>{born(person)}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </FigureSection>
  );
}
