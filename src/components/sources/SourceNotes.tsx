import type { CalculationNote, PublisherNote, SourceNote, SourceNoteList } from "@/lib/provenance/source-notes";
import type { SourcePresentationState, SourceRightsDisclosure } from "@/lib/data/sources";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import "./sources.css";

/** The notes a figure or a section uses, in one line beneath it. */
export function SourceLine({ notes }: { notes: readonly SourceNote[] }) {
  return (
    <ul className="source-line">
      {notes.map((note) => (
        <li key={note.id}>
          <b>{note.mark}</b> {note.kind === "publisher" ? <a href={`#${note.id}`}>{note.name}</a> : <span>{note.name}</span>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Every publisher and every calculation the page cites, in the order a reader
 * meets them. Each entry says which edition was read, on what terms, and
 * whether the publisher still updates it.
 */
export function SourceNotes({ notes: { publishers, calculations }, headingLevel = 3, fold = false }: {
  notes: SourceNoteList;
  headingLevel?: 2 | 3 | 4;
  /** On a phone the list waits behind a line of words, and a mark that leads into it opens it. For a page with many sources. */
  fold?: boolean;
}) {
  const Heading = `h${headingLevel}` as const;
  const list = (
    <div className="source-notes">
      {publishers.length > 0 ? (
        <ol>
          {publishers.map((note) => (
            <Publisher key={note.id} note={note} />
          ))}
        </ol>
      ) : null}
      {calculations.length > 0 ? (
        <>
          <Heading>Worked out by Civica</Heading>
          <ol className="source-notes__calculations">
            {calculations.map((note) => (
              <Calculation key={note.id} note={note} />
            ))}
          </ol>
        </>
      ) : null}
    </div>
  );
  return fold ? <PhoneFold summary="Every source and calculation on this page">{list}</PhoneFold> : list;
}

/** The terms in a reader's words. The rights record behind them is on /licensing. */
const TERMS: Readonly<Record<string, string>> = { "US-PUBLIC-DOMAIN": "Public domain", "CC0-1.0": "CC0", "CC-BY-4.0": "CC BY 4.0" };
const termsOf = ({ license, reviewStatus }: SourceRightsDisclosure) => (reviewStatus === "pending" ? "Publisher’s own terms, review pending" : (TERMS[license] ?? license));
const STATES: Readonly<Record<SourcePresentationState, string>> = {
  live: "Updated by its publisher",
  frozen: "Fixed edition",
  experimental: "Experimental",
  unknown: "Updates not on record",
};

const Mark = ({ children }: { children: string }) => <span className="source-notes__mark">{children}</span>;

function Publisher({ note: { id, mark, name, edition, url, readOn, disclosure } }: { note: PublisherNote }) {
  return (
    <li id={id}>
      <Mark>{mark}</Mark>
      <b>{name}</b>
      <span className="source-notes__edition">
        {edition ?? "Edition not stated"}. {readOn ? `Read ${readOn}.` : "The day it was read is not on record."}
      </span>
      <span>
        <a href={disclosure.rights.termsUrl}>{termsOf(disclosure.rights)}</a>
      </span>
      <span className="source-notes__state">
        <i className={`source-dot source-dot--${disclosure.state}`} aria-hidden="true" /> {STATES[disclosure.state]}
      </span>
      {url ? (
        <a href={url} rel="external noreferrer">
          Publisher’s page<span className="sr-only">: {name}</span>
        </a>
      ) : null}
    </li>
  );
}

function Calculation({ note: { id, mark, name } }: { note: CalculationNote }) {
  return (
    <li id={id}>
      <Mark>{mark}</Mark>
      <span>{name}</span>
    </li>
  );
}
