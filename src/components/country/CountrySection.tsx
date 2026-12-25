import type { ReactNode } from "react";

import "./country-section.css";

/**
 * One part of a country's page: a heavy rule, a large title, and the figures
 * under it. Its place in the strip at the top is `COUNTRY_SECTIONS`.
 */
export function CountrySection({ id, title, dek, more, absent, children }: {
  id: string;
  title: ReactNode;
  /** One or two sentences, where the title and the figures leave something out. */
  dek?: ReactNode;
  /** A link to where the rest is. */
  more?: ReactNode;
  /** What is not on record, when there is nothing else to show. The part then takes one line and keeps its address. */
  absent?: ReactNode;
  children?: ReactNode;
}) {
  if (absent) {
    return (
      <section className="country-section" id={id} aria-labelledby={`${id}-title`} data-absent="">
        <h2 id={`${id}-title`}>{title}</h2>
        <p>{absent}</p>
      </section>
    );
  }
  return (
    <section className="country-section" id={id} aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>{title}</h2>
        {more ? <p className="country-section__more">{more}</p> : null}
        {dek ? <div className="country-section__dek">{dek}</div> : null}
      </header>
      {children}
    </section>
  );
}
