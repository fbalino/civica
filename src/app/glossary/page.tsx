import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { withOg } from "@/lib/og";
import {
  getGlossaryGroups,
  type GlossarySeeAlso,
  type GlossaryTerm,
} from "@/lib/data/glossary";
import { SectionNav } from "@/components/SectionNav";
import { PageHeader } from "@/components/PageHeader";
import { Disclosure } from "@/components/editorial/Disclosure";
import { Note } from "@/components/editorial/Notice";
import "@/app/styles/routes/glossary.css";

const TITLE = "Glossary of Governance Terms";
const DESCRIPTION =
  "Plain-language definitions for the governance and research terms Civica Atlas uses across country profiles, Governance Evidence, Conditions, the archived Index, and Pulse.";
const CANONICAL = "https://civicaatlas.org/glossary";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: CANONICAL },
  openGraph: withOg({
    title: `${TITLE} · Civica Atlas`,
    description: DESCRIPTION,
    url: CANONICAL,
    type: "article",
  }),
};

/** In-page anchors render as plain <a>; internal routes use Next <Link>. */
function SeeAlsoLink({ link }: { link: GlossarySeeAlso }) {
  if (link.href.startsWith("#")) {
    return <a href={link.href}>{link.label}</a>;
  }
  return <Link href={link.href}>{link.label}</Link>;
}

/** A definition's first sentence says what the word means. A short definition stays whole. */
function splitDefinition(definition: string): [meaning: string, rest: string | null] {
  const [, first, rest] = /^(.+?[.!?])\s+(?=[A-Z“])([\s\S]*)$/.exec(definition) ?? [];
  return first && rest.length > 110 ? [first, rest] : [definition, null];
}

/** The word and its meaning in one line; the rest, the source, and related words inside. */
function GlossaryEntry({ term }: { term: GlossaryTerm }) {
  const [meaning, rest] = splitDefinition(term.definition);
  return (
    <Disclosure
      id={term.id}
      className="glossary-term"
      summary={
        <>
          <h3>{term.term}</h3>
          <span>{meaning}</span>
        </>
      }
    >
      <div className="glossary-term__rest">
        {rest ? <p>{rest}</p> : null}
        {term.source ? (
          <p>
            Source:{" "}
            {term.source.url ? (
              term.source.url.startsWith("/") ? (
                <Link href={term.source.url}>{term.source.name}</Link>
              ) : (
                <a href={term.source.url} target="_blank" rel="noreferrer">
                  {term.source.name}
                </a>
              )
            ) : (
              term.source.name
            )}
          </p>
        ) : null}
        {term.seeAlso && term.seeAlso.length > 0 ? (
          <p>
            See also:{" "}
            {term.seeAlso.map((link, i) => (
              <Fragment key={link.href + link.label}>
                {i > 0 ? ", " : null}
                <SeeAlsoLink link={link} />
              </Fragment>
            ))}
          </p>
        ) : null}
        {term.tag ? <p>Kind of term: {term.tag}</p> : null}
      </div>
    </Disclosure>
  );
}

export default function GlossaryPage() {
  const groups = getGlossaryGroups();
  const letters = groups.map(({ letter }) => ({ id: `letter-${letter}`, label: letter }));
  const termCount = groups.reduce((sum, g) => sum + g.terms.length, 0);

  return (
    <>
      <PageHeader
        titleId="glossary-hero-title"
        display
        title="Glossary"
        description={
          <>
            Plain-language definitions for the governance and research terms
            Civica Atlas uses across country profiles, Governance Evidence,
            Conditions, the archived Index, and Pulse — each with its reference
            and methodology link where relevant.
          </>
        }
      />

      <SectionNav label="Alphabetical index" items={letters} />

      <div className="page">
        {groups.map((group) => (
          <section key={group.letter} id={`letter-${group.letter}`} className="glossary-letter">
            <h2>{group.letter}</h2>
            <div>
              {group.terms.map((term) => (
                <GlossaryEntry key={term.id} term={term} />
              ))}
            </div>
          </section>
        ))}

        <Note>
          {termCount} terms. Definitions are written for general readers in our
          own words and paraphrase the cited reference for each entry; for the
          precise measures behind the Civica Index, see the{" "}
          <Link href="/civica-index/methodology">Index methodology</Link>.
        </Note>
      </div>
    </>
  );
}
