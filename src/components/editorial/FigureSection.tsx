import type { ReactNode } from "react";

import "./figure-section.css";

export interface FigureSectionProps {
  id?: string;
  /** The finding, as a sentence. */
  title: ReactNode;
  headingLevel?: 2 | 3;
  /** What to know before reading the figure: scope, method, limits. */
  notes?: ReactNode;
  /** Choices that change the figure, under the notes. */
  tools?: ReactNode;
  /** The figure or figures. */
  children: ReactNode;
  /** Sources and calculations, under the figure. */
  source?: ReactNode;
  /** For a map or a table that needs the whole width: the words go above it. */
  wide?: boolean;
}

/**
 * A finding and its notes beside the figure that shows it. The words stay in
 * view while a long figure passes. Where the page is too narrow they stand
 * above it. A single kit figure can do the same by itself: pass it `beside`.
 */
export function FigureSection({ id, title, headingLevel = 3, notes, tools, children, source, wide = false }: FigureSectionProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <section className="figure-section" id={id} data-wide={wide ? "" : undefined}>
      <header className="figure-section__words">
        <Heading>{title}</Heading>
        {notes ? <div className="figure-section__notes">{notes}</div> : null}
        {tools ? <div className="figure-section__tools">{tools}</div> : null}
      </header>
      <div className="figure-section__figure">
        {children}
        {source ? <div className="figure-section__source">{source}</div> : null}
      </div>
    </section>
  );
}
