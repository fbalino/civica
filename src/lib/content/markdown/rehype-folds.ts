/**
 * Long documents keep the start of each section in view and fold the rest.
 *
 * A section is a second-level heading and everything up to the next one. When
 * what follows its first blocks is long, those later blocks move into a
 * `<document-fold>`, which `<MarkdownContent>` renders as the shared
 * `Disclosure`. Every word stays in the page, so find-in-page and links to an
 * anchor still reach it.
 */
import type { Element, ElementContent, Root, RootContent } from "hast";
import type { Plugin } from "unified";

export interface FoldOptions {
  /** Blocks after the heading that stay in view. A list or a table introduced by a colon stays with its sentence. */
  keep: number;
  /** Anchors of sections that never fold. */
  open?: readonly string[];
  /** The least number of words worth folding. */
  words?: number;
}

export const FOLD_TAG = "document-fold";

const textOf = (node: RootContent | ElementContent): string =>
  node.type === "text" ? node.value : "children" in node ? node.children.map(textOf).join(" ") : "";

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const isElement = (node: RootContent): node is Element => node.type === "element";

export const rehypeFolds: Plugin<[FoldOptions], Root> = ({ keep, open = [], words = 120 }) => (tree) => {
  const sections: RootContent[][] = [[]];
  for (const node of tree.children) {
    if (isElement(node) && node.tagName === "h2") sections.push([]);
    sections.at(-1)!.push(node);
  }
  tree.children = sections.flatMap((section) => {
    const heading = section[0];
    if (!heading || !isElement(heading) || heading.tagName !== "h2" || open.includes(String(heading.properties.id ?? ""))) return section;
    const blocks = section.filter(isElement);
    let last = Math.min(keep, blocks.length - 1);
    if (/:\s*$/.test(textOf(blocks[last])) && last < blocks.length - 1) last += 1;
    const cut = section.indexOf(blocks[last]) + 1;
    const rest = section.slice(cut);
    const count = countWords(rest.map(textOf).join(" "));
    if (count < words) return section;
    const fold: Element = {
      type: "element",
      tagName: FOLD_TAG,
      properties: { subject: textOf(heading).replace(/\s+/g, " ").trim(), words: count },
      children: rest as ElementContent[],
    };
    return [...section.slice(0, cut), fold];
  });
};
