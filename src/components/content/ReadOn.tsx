import type { ReactNode } from "react";

import { Disclosure } from "@/components/editorial/Disclosure";
import { formatPublicNumber } from "@/lib/i18n/presentation";

/**
 * The rest of a section of a long document, folded under its first
 * paragraphs. `subject` is the section's heading, for a reader who meets the
 * control without seeing it. `<MarkdownContent fold>` adds it by itself.
 */
export function ReadOn({ subject, words, children }: { subject: string; /** How long the rest is. */ words?: number; children: ReactNode }) {
  return (
    <Disclosure summary={<>Read on<span className="sr-only">: {subject}</span></>} meta={words ? `${formatPublicNumber(words)} words` : undefined}>
      {children}
    </Disclosure>
  );
}
