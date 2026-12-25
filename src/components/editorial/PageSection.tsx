import { useId, type ReactNode } from "react";

import "./page-section.css";

export interface PageSectionProps {
  /** The anchor a SectionNav links to. */
  id?: string;
  /** A word or two: what the figures under it are about. The findings stand with the figures. */
  title: ReactNode;
  /** One or two sentences that hold for every figure of the section. */
  lead?: ReactNode;
  children: ReactNode;
}

/** One part of a long page: a line of ink, a large name, and the figures that belong to it. */
export function PageSection({ id, title, lead, children }: PageSectionProps) {
  const heading = useId();
  return (
    <section className="page-section" id={id} aria-labelledby={heading}>
      <header className="page-section__head">
        <h2 id={heading}>{title}</h2>
        {lead ? <div className="page-section__lead">{lead}</div> : null}
      </header>
      {children}
    </section>
  );
}
