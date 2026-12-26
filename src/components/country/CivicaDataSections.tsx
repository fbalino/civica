import type { ReactNode } from "react";

import { ThumbIndex } from "@/components/almanac/ThumbIndex";
import { SectionFromAddress } from "@/components/country-data/SectionFromAddress";
import { SectionSheet } from "@/components/country-data/SectionSheet";
import { CountrySection } from "./CountrySection";

export interface CivicaDataSectionItem {
  /** Stable section id: also the URL hash, the `?section=` value and the scroll anchor. */
  id: string;
  label: string;
  /** What the section says, in a few words, for the list the page opens with. */
  says: string;
  /** For its tab at the edge of the page, when the label is too long to stand on one. */
  short?: string;
  /** What is not on record, when there is nothing else to show. The section then takes one line. */
  absent?: ReactNode;
  /** A sentence under the title, where the section needs one. */
  dek?: ReactNode;
  content: ReactNode;
}

/**
 * The Among all states tab: what it is for, a list of what it holds, each entry with
 * its answer, then the sections under one another. The tabs at the edge of the page lead
 * through them, and on a phone a bar that opens the same list. Everything is
 * in the server's HTML; the browser only follows older addresses.
 */
export function CivicaDataSections({ lead, items, elsewhere }: {
  /** What the tab is for, and where the rest is. It links to every section in `elsewhere`, under that section's id. */
  lead: ReactNode;
  items: readonly CivicaDataSectionItem[];
  /** Where sections that have moved stand now, by id. */
  elsewhere: Readonly<Record<string, string>>;
}) {
  return (
    <>
      <p className="data-lead">{lead}</p>
      <nav className="data-contents" aria-label="On this page">
        <ol>
          {items.map(({ id, label, says }) => (
            <li key={id}>
              <a href={`#${id}`}>
                <b>{label}</b>
                <span>{says}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div>
        <SectionSheet sections={items.map(({ id, label, says }) => ({ id, label, says }))} />
        <div className="thumb-indexed">
          <ThumbIndex label="Sections of this page" subjects={items.map(({ id, label, short, absent }) => ({ id, label, short, count: absent ? 0 : 1, themes: [] }))} />
          <div className="data-sections">
            {items.map(({ id, label, absent, dek, content }) => (
              <CountrySection key={id} id={id} title={label} dek={dek} absent={absent}>
                {content}
              </CountrySection>
            ))}
          </div>
        </div>
      </div>
      <SectionFromAddress ids={items.map(({ id }) => id)} moved={elsewhere} />
    </>
  );
}
