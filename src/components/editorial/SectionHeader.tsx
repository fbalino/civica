import type { ReactNode } from "react";

interface SectionHeaderProps {
  title: ReactNode;
  /** One sentence, only if the title cannot carry it. */
  dek?: ReactNode;
}

export function SectionHeader({ title, dek }: SectionHeaderProps) {
  return (
    <header className="editorial-section-header">
      <h2>{title}</h2>
      {dek ? <p>{dek}</p> : null}
    </header>
  );
}
