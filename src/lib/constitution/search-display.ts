import type { ConstitutionSearchHighlightSegment, ConstitutionSearchResult } from "./search-contract";

/** A search result as a reader meets it: where it stands, and the words around the match. */
export interface PassageDisplay {
  /** The article where the words name it, otherwise the heading they stand under. */
  title: string;
  /** The chapter an article named in the title stands in. */
  within: string | null;
  /** Null when the match is in the heading and there is no text besides it. */
  excerpt: ConstitutionSearchHighlightSegment[] | null;
}

const ARTICLE = /^((?:Article|Art\.|Section|Amendment)\s+\d+[A-Z]?)\b\s*(?:[.:]\s*)?/i;
/** A heading set in brackets of its own: "(Right to strike)", "[Human dignity]". */
const BRACKETED = /^([([][^)\]]{3,90}[)\]])\s+(?=\p{Lu})/u;
/** Words that begin a sentence and seldom stand in a heading after its first word. */
const OPENER = /\s(?:The|Everyone|Everybody|Every|All|No|Any|Each|It)\s/g;
const SMALL_WORD = /(?:^|\s)(?:of|and|or|the|a|an|in|on|to|for|by|with|from|as)$/i;
const VERB = /\b(?:shall|must|may|is|are|was|were|be|has|have|can|will)\b/i;
const LONGEST_HEADING = 100;

/** How much of the text is a heading that runs into its first sentence. Zero unless that is clear. */
function headingLength(text: string): number {
  const bracketed = BRACKETED.exec(text);
  if (bracketed) return bracketed[0].length;
  // "Freedom of the Press Freedom of the press shall be guaranteed": the sentence takes up the heading's first word.
  const [first = ""] = /^\p{Lu}\p{L}{3,}/u.exec(text) ?? [];
  const again = first ? text.indexOf(` ${first} `, first.length) : -1;
  if (again > 0 && again <= LONGEST_HEADING && !VERB.test(text.slice(0, again)) && !SMALL_WORD.test(text.slice(0, again)) && !/[.;:,]/.test(text.slice(0, again))) return again + 1;
  for (const { index } of text.matchAll(OPENER)) {
    const heading = text.slice(0, index);
    if (index > LONGEST_HEADING || VERB.test(heading) || /[.;:]$/.test(heading)) return 0;
    if (!SMALL_WORD.test(heading)) return index + 1;
  }
  return 0;
}

function dropStart(segments: readonly ConstitutionSearchHighlightSegment[], count: number): ConstitutionSearchHighlightSegment[] {
  let left = count;
  return segments.flatMap((segment) => {
    const cut = Math.min(left, segment.text.length);
    left -= cut;
    return cut === segment.text.length ? [] : [{ ...segment, text: segment.text.slice(cut) }];
  });
}

const withoutBrackets = (text: string) => text.replace(/^[([](.*)[)\]]$/, "$1");

/**
 * The index stores a passage as one run of words, so a heading runs into the
 * text under it and the excerpt stops where the index cuts it. This takes the
 * heading out of the text, names the article where the words themselves do,
 * and marks a cut. It never supplies a word that the text does not have.
 */
export function displayPassage({ headingLabel, highlightSegments }: Pick<ConstitutionSearchResult["passage"], "headingLabel" | "highlightSegments">): PassageDisplay {
  const text = highlightSegments.map(({ text: part }) => part).join("");
  const label = headingLabel?.trim() || null;
  let title = label ?? "Constitutional provision";
  let within: string | null = null;
  let taken = 0;

  const own = label ? [label, label.replace(/^(?:[A-Za-z]+\s+)?[\dIVXLC]+[A-Z]?\.\s+/, "")].find((said) => said.length > 2 && text.toLowerCase().startsWith(said.toLowerCase())) : undefined;
  if (own) {
    taken = own.length;
  } else {
    const article = ARTICLE.exec(text);
    if (article) {
      taken = article[0].length;
      const heading = headingLength(text.slice(taken));
      const said = withoutBrackets(text.slice(taken, taken + heading).trim());
      taken += heading;
      title = said ? `${article[1]}. ${said}` : article[1];
      within = label && !label.toLowerCase().startsWith(article[1].toLowerCase()) ? label : null;
    }
  }

  const rest = text.slice(taken);
  const from = taken + (/^[\s.:]*/.exec(rest)?.[0].length ?? 0);
  if (from >= text.length) return { title, within, excerpt: null };
  const excerpt = dropStart(highlightSegments, from);
  // A cut at the start leaves the middle of a sentence; one at the end, no stop.
  if (/^\p{Ll}/u.test(text.slice(from))) excerpt.unshift({ text: "… ", highlighted: false });
  if (!/[.!?;:]["”’)\]]?\s*$/.test(text)) excerpt.push({ text: " …", highlighted: false });
  return { title, within, excerpt };
}
