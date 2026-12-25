import { isValidElement, type ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { formatPublicNumber } from "@/lib/i18n/presentation";

/** As much of the folded text as names its subject on one line. */
const OPENING = 90;

/** The words of what React is about to draw. */
export const textOf = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "";
};
const plain = (text: string) => text.replace(/\s+/g, " ").trim();

const headingsIn = (node: ReactNode): string[] => {
  if (Array.isArray(node)) return node.flatMap(headingsIn);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  return node.type === "h3" ? [plain(textOf(node.props.children))] : headingsIn(node.props.children);
};

/** What is under the fold: the names of its parts, or else how it begins. */
export function foldContents(children: ReactNode): { words: number; hint: string } {
  const blocks = (Array.isArray(children) ? children : [children]).map((block) => plain(textOf(block))).filter(Boolean);
  const text = blocks.join(" ");
  const words = text ? text.split(" ").length : 0;
  const parts = headingsIn(children);
  if (parts.length > 0) return { words, hint: parts.join(", ") };
  if (text.length <= OPENING) return { words, hint: text };
  return { words, hint: `${text.slice(0, text.lastIndexOf(" ", OPENING)).replace(/[\s,;:.—–-]+$/, "")}…` };
}

/**
 * The rest of a section of a long document, folded under its first
 * paragraphs. It says what is inside and how long that is. `subject` is the
 * section's heading, for a reader who meets the control without seeing it.
 * `<MarkdownContent fold>` adds it by itself.
 */
export function ReadOn({ subject, children }: { subject: string; children: ReactNode }) {
  const { words, hint } = foldContents(children);
  return (
    <Disclosure
      className="read-on"
      summary={
        <>
          Read on<span className="sr-only">: {subject}.</span> <span className="read-on__hint">{hint}</span>
        </>
      }
      meta={`${formatPublicNumber(words)} words`}
    >
      {children}
    </Disclosure>
  );
}
