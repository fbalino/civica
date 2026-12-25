import type { SourceNote } from "@/lib/provenance/source-notes";
import "./sources.css";

const spoken = (note: SourceNote) => (note.kind === "publisher" ? `Source ${note.mark}: ${note.name}` : `Note ${note.mark}: worked out by Civica`);

/**
 * The small numbers and letters after a value or a sentence: which publisher
 * it is from, and which arithmetic is Civica's. Each leads to its note at the
 * foot of the page.
 */
export function SourceMark({ notes }: { notes: readonly SourceNote[] }) {
  if (notes.length === 0) return null;
  return (
    <sup className="source-mark">
      {notes.map((note) => (
        <a key={note.id} href={`#${note.id}`} aria-label={spoken(note)}>
          {note.mark}
        </a>
      ))}
    </sup>
  );
}
