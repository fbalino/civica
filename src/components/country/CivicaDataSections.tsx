import type { ReactNode } from "react";

import { ThumbIndex } from "@/components/almanac/ThumbIndex";
import { SectionFromAddress } from "@/components/country-data/SectionFromAddress";
import { CountrySection } from "./CountrySection";

export interface CivicaDataSectionItem {
  /** Stable section id: also the URL hash, the `?section=` value and the scroll anchor. */
  id: string;
  label: string;
  /** What the section says, in a few words, for the list the page opens with. */
  says: string;
  /** Figures and tables in it: the length of its tab at the edge of the page. */
  figures: number;
  /** What is not on record, when there is nothing else to show. The section then takes one line. */
  absent?: ReactNode;
  content: ReactNode;
}

/**
 * The Civica Data tab: a list of what it holds, each entry with its answer,
 * then the sections under one another. The tabs at the edge of the page lead
 * through them. Everything is in the server's HTML; the only thing the browser
 * adds is an older `?section=` address.
 */
export function CivicaDataSections({ items }: { items: readonly CivicaDataSectionItem[] }) {
  return (
    <>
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
      <div className="thumb-indexed">
        <ThumbIndex label="Sections of this page" unit={["figure", "figures"]} subjects={items.map(({ id, label, figures }) => ({ id, label, count: figures, themes: [] }))} />
        <div className="data-sections">
          {items.map(({ id, label, absent, content }) => (
            <CountrySection key={id} id={id} title={label} absent={absent}>
              {content}
            </CountrySection>
          ))}
        </div>
      </div>
      <SectionFromAddress ids={items.map(({ id }) => id)} />
    </>
  );
}
