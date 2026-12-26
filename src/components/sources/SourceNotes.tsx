import type { ReactNode } from "react";

import type { CalculationNote, PublisherNote, SourceNote, SourceNoteList } from "@/lib/provenance/source-notes";
import { sourceTermsInWords, type SourcePresentationState } from "@/lib/data/sources";
import { PhoneFold } from "@/components/editorial/PhoneFold";
import { InfoNote } from "./InfoNote";
import { SourceNoteCards } from "./SourceNoteCards";
import "./sources.css";

/** Short publisher name for the compact line under a figure; disambiguates when two entries share one publisher. */
function shortPublisherName(note: PublisherNote, all: readonly PublisherNote[]): string {
  const parts = note.name.split(",").map((part) => part.trim()).filter(Boolean);
  const first = parts[0] ?? note.disclosure.label;
  const duplicates = all.filter((other) => other.id !== note.id && (other.name.split(",")[0]?.trim() ?? other.disclosure.label) === first);
  if (duplicates.length === 0 || parts.length < 2) return first;
  return `${first}, ${parts[1]}`;
}

/**
 * The publishers behind a figure or a section, in one compact line of short
 * names. Each name opens its source card. Optional notes and calculation
 * explanations sit one press away behind `InfoNote`.
 */
export function SourceLine({
  notes,
  about,
  aboutLabel = "About these figures",
  showCalculations = true,
}: {
  notes: readonly SourceNote[];
  /** Extra explanation or definitions held one press away beside the publishers. */
  about?: ReactNode;
  /** Accessible name and heading for the info popover when `about` is shown. */
  aboutLabel?: string;
  /** Set to `false` when the enclosing `ChartFigure` already prints the calculation in `about`. */
  showCalculations?: boolean;
}) {
  const publishers = notes.filter((note): note is PublisherNote => note.kind === "publisher");
  const calculations = notes.filter((note): note is CalculationNote => note.kind === "calculation");
  const list =
    publishers.length > 0 ? (
      <ul className="source-line">
        {publishers.map((note, i) => (
          <li key={note.id}>
            <a href={`#${note.id}`} aria-label={`Source ${note.mark}: ${note.name}`}>
              {shortPublisherName(note, publishers)}
            </a>
            {i < publishers.length - 1 ? ", " : null}
          </li>
        ))}
      </ul>
    ) : calculations.length > 0 ? (
      <ul className="source-line">
        {calculations.map((note, i) => (
          <li key={note.id}>
            <a href={`#${note.id}`} aria-label={`Note ${note.mark}: worked out by Civica`}>
              Worked out by Civica
            </a>
            {i < calculations.length - 1 ? ", " : null}
          </li>
        ))}
      </ul>
    ) : null;

  const extraCalculations = showCalculations && publishers.length > 0 ? calculations : [];
  if (!about && extraCalculations.length === 0) return list;

  return (
    <div className="source-line-bar">
      {list}
      <InfoNote label={about ? aboutLabel : "Worked out by Civica"}>
        {about}
        {extraCalculations.map((note) => (
          <p key={note.id}>{note.name}</p>
        ))}
      </InfoNote>
    </div>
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
  return (
    <>
      {fold ? <PhoneFold summary="Every source and calculation on this page">{list}</PhoneFold> : list}
      <SourceNoteCards />
    </>
  );
}

const STATES: Readonly<Record<SourcePresentationState, string>> = {
  live: "Updated by its publisher",
  frozen: "Fixed edition",
  experimental: "Experimental",
  unknown: "Updates not on record",
};

const Mark = ({ children }: { children: string }) => <span className="source-notes__mark">{children}</span>;

function Publisher({ note: { id, mark, name, edition, url, readOn, disclosure } }: { note: PublisherNote }) {
  return (
    <li id={id} data-note-kind="publisher">
      <Mark>{mark}</Mark>
      <b>{name}</b>
      <span className="source-notes__edition">
        {edition ?? "Edition not stated"}. {readOn ? `Read ${readOn}.` : "The day it was read is not on record."}
      </span>
      <span>
        <a data-note-part="terms" href={disclosure.rights.termsUrl}>
          {sourceTermsInWords(disclosure.rights)}
        </a>
      </span>
      <span className="source-notes__state">
        <i className={`source-dot source-dot--${disclosure.state}`} aria-hidden="true" /> {STATES[disclosure.state]}
      </span>
      {url ? (
        <a data-note-part="link" href={url} rel="external noreferrer">
          Publisher’s page<span className="sr-only">: {name}</span>
        </a>
      ) : null}
    </li>
  );
}

function Calculation({ note: { id, mark, name } }: { note: CalculationNote }) {
  return (
    <li id={id} data-note-kind="calculation">
      <Mark>{mark}</Mark>
      <span data-note-part="text">{name}</span>
    </li>
  );
}
