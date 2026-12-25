import {
  buildSourceDotDisclosure,
  type SourceDotDisclosure,
  type SourcePresentationState,
  type SourceRightsDisclosure,
} from "@/lib/data/sources";
import { formatPublicDate } from "@/lib/i18n/presentation";

/**
 * The numbered notes of one page. A number is a publisher's record, a letter
 * is arithmetic Civica did. Both are given out in the order a reader meets
 * them, so a page never numbers anything by hand:
 *
 *   const notes = createSourceNotes({ publishers: {…}, calculations: {…} });
 *   <p>… {<SourceMark notes={notes.cite("wb", "gap")} />}</p>
 *   <SourceNotes notes={notes.list()} />
 *
 * Call `cite` in the page's own body and hand the result to the parts of the
 * page: JSX is evaluated in reading order, while components may render in any.
 * `list` closes the registry. A mark cited after it would have no note, so
 * that is an error.
 */
export interface PublisherSource {
  /** Source id, for its name, state and terms. */
  source: string;
  /** The publisher's series or dataset, when its own name does not say it. */
  name?: string;
  /** Which edition was read, in words. */
  edition?: string;
  retrievedAt: string | Date | null | undefined;
  state?: SourcePresentationState;
  rights?: SourceRightsDisclosure;
  /** Where a reader can check it. */
  url?: string;
}

interface Note {
  /** Its place in the list: "3" or "b". */
  mark: string;
  /** The anchor of its full entry. */
  id: string;
  name: string;
}
export interface PublisherNote extends Note {
  kind: "publisher";
  edition: string | null;
  url: string | null;
  /** The day the record was read, in words. Null when it is not on record. */
  readOn: string | null;
  disclosure: SourceDotDisclosure;
}
export interface CalculationNote extends Note {
  kind: "calculation";
}
export type SourceNote = PublisherNote | CalculationNote;

export interface SourceNoteList {
  publishers: readonly PublisherNote[];
  calculations: readonly CalculationNote[];
}

/** Arithmetic that recurs across pages, worded once. */
export const CALCULATION_NOTES = {
  gap: "Civica took the widest difference between the figures printed for one year and measured the same way, after rounding. For an amount it divided that by the figure shown.",
} as const;

/** 0 is a, 25 is z, 26 is aa. */
function letter(index: number): string {
  const last = String.fromCharCode(97 + (index % 26));
  return index < 26 ? last : letter(Math.floor(index / 26) - 1) + last;
}

export function createSourceNotes<Publisher extends string, Calculation extends string = never>(known: {
  publishers: Readonly<Record<Publisher, PublisherSource>>;
  calculations?: Readonly<Record<Calculation, string>>;
}) {
  const cited = new Map<string, SourceNote>();
  const publishers: PublisherNote[] = [];
  const calculations: CalculationNote[] = [];
  let closed = false;

  const add = (key: Publisher | Calculation): SourceNote => {
    if (key in known.publishers) {
      const source = known.publishers[key as Publisher];
      const disclosure = buildSourceDotDisclosure({ ...source, upstreamVintage: source.edition });
      const note: PublisherNote = {
        kind: "publisher",
        mark: String(publishers.length + 1),
        id: `source-${key}`,
        name: source.name ?? disclosure.label,
        edition: source.edition ?? null,
        url: source.url ?? null,
        readOn: source.retrievedAt ? formatPublicDate(source.retrievedAt, { year: "numeric", month: "short", day: "numeric" }) : null,
        disclosure,
      };
      publishers.push(note);
      return note;
    }
    const text = known.calculations?.[key as Calculation];
    if (text === undefined) throw new Error(`No note is registered for "${key}"`);
    const note: CalculationNote = { kind: "calculation", mark: letter(calculations.length), id: `calculation-${key}`, name: text };
    calculations.push(note);
    return note;
  };

  return {
    /** The notes a mark points to, numbers before letters. */
    cite(...keys: readonly (Publisher | Calculation)[]): SourceNote[] {
      if (closed) throw new Error(`"${keys.join(", ")}" is cited after the page's notes were listed`);
      const notes = keys.map((key) => {
        const note = cited.get(key) ?? add(key);
        cited.set(key, note);
        return note;
      });
      return notes.sort((a, b) => place(a) - place(b));
    },
    /** Everything cited, in order. Call it once, at the foot of the page. */
    list(): SourceNoteList {
      closed = true;
      return { publishers, calculations };
    },
  };

  /** Numbers in order, then letters in order. */
  function place(note: SourceNote): number {
    return note.kind === "publisher" ? publishers.indexOf(note) : publishers.length + calculations.indexOf(note);
  }
}
