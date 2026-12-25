/** Two repairs of the stored text on its way to a reader. The stored rows and the search index stay as they are. */

/** Longer than any heading in the texts held; a few old statutes set whole sentences the same way. */
const HEADING_MAX = 160;

/**
 * Constitute sets its prose as `<p class="content">` and the headings of single
 * articles as a paragraph without a class. The class does not survive the
 * sanitizer, so the heading becomes one here, for readers and for the outline.
 */
export function withArticleHeadings(html: string): string {
  return html.replace(/^\s*<p>([\s\S]*?)<\/p>/, (paragraph, text: string) => (text.length <= HEADING_MAX ? `<h4>${text}</h4>` : paragraph));
}

/**
 * The closing clause of the United States text is stored in front of its
 * preamble, as a section without a heading that holds clause 116. Its number
 * says where it belongs.
 */
export function clausesInOrder(raw: readonly unknown[]): readonly unknown[] {
  const [first, ...rest] = raw as { sectionId?: unknown; headingLabel?: unknown; html?: unknown }[];
  if (first?.sectionId !== "section/0" || first.headingLabel) return raw;
  const number = /id="section\/(\d+)"/.exec(String(first.html ?? ""))?.[1];
  const before = number ? rest.findLastIndex(({ sectionId }) => Number(/^section\/(\d+)$/.exec(String(sectionId))?.[1] ?? Infinity) < Number(number)) : -1;
  return before < 0 ? raw : [...rest.slice(0, before + 1), first, ...rest.slice(before + 1)];
}
