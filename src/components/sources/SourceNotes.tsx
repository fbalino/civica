import type { CalculationNote, PublisherNote, SourceNote, SourceNoteList } from "@/lib/provenance/source-notes";
import { sourcePresentationStateLabel } from "@/lib/data/sources";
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
export function SourceNotes({ notes: { publishers, calculations }, headingLevel = 3 }: { notes: SourceNoteList; headingLevel?: 2 | 3 | 4 }) {
  const Heading = `h${headingLevel}` as const;
  return (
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
}

const Mark = ({ children }: { children: string }) => <span className="source-notes__mark">{children}</span>;

function Publisher({ note: { id, mark, name, edition, url, disclosure } }: { note: PublisherNote }) {
  return (
    <li id={id}>
      <Mark>{mark}</Mark>
      <b>{name}</b>
      <span>
        {edition ?? "Edition not stated"}. Read {disclosure.timestamp}.
      </span>
      <span>{disclosure.rightsLabel}</span>
      <span className="source-notes__state">
        <i className={`source-dot source-dot--${disclosure.state}`} aria-hidden="true" /> {sourcePresentationStateLabel(disclosure.state)}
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
