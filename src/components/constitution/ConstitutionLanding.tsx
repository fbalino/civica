import Link from "next/link";

import { SourceDot } from "@/components/SourceDot";
import { Beeswarm } from "@/components/charts/distribution";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { getTopicLabel, getTopicTaxonomy } from "@/lib/constitute/topics";
import { FEATURED_TOPICS } from "@/lib/constitution/featured-topics";
import { constitutionReaderPath, DEFAULT_MAX_SLUGS } from "@/lib/constitution/slugs";
import type { IndexedConstitutionCountry } from "@/lib/db/queries-constitution-index";
import { FigureSection } from "@/components/editorial/FigureSection";
import { ConstitutionSearchForm } from "./ConstitutionSearchForm";

interface ConstitutionLandingProps {
  countries: IndexedConstitutionCountry[];
  /** The country a topic opens on. */
  startSlug: string;
  sourceRetrievedAt: Date | string | null;
}

/** The publisher joins laws from 1215 on into one British text, which has no year of its own. */
const COMPOSITE = "united-kingdom";

function halfSince(years: readonly number[]): number {
  const sorted = [...years].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** What a reader finds under the title: every text by a word, by a question, by its age, and by country. */
export function ConstitutionLanding({ countries, startSlug, sourceRetrievedAt }: ConstitutionLandingProps) {
  const total = countries.length;
  const topicCount = new Set(getTopicTaxonomy().leaves.map(({ key }) => key)).size;
  const dated = countries.flatMap(({ slug, name, year }) => (year === null || slug === COMPOSITE ? [] : [{ key: slug, name, value: year }]));
  const source = (
    <>
      Constitute Project, CC BY-NC 3.0 <SourceDot source="constitute_project" retrievedAt={sourceRetrievedAt} />
    </>
  );
  return (
    <>
      <section className="constitution-landing__search" aria-labelledby="constitution-search-heading">
        <h2 id="constitution-search-heading">Search inside every text</h2>
        <ConstitutionSearchForm />
      </section>

      <section className="constitution-landing__figure" aria-labelledby="constitution-topics-heading">
        <h2 id="constitution-topics-heading">By topic</h2>
        <FigureSection
          title="One question, the answer of each country"
          notes={<p>Choose a question and read the passages side by side, for up to {DEFAULT_MAX_SLUGS} countries at a time. The page it opens has {topicCount} in all.</p>}
        >
          <ul className="constitution-landing__topics">
            {FEATURED_TOPICS.map((key) => (
              <li key={key}>
                <Link href={constitutionReaderPath([startSlug], { topic: key })}>
                  {getTopicLabel(key)}
                </Link>
              </li>
            ))}
          </ul>
        </FigureSection>
      </section>

      {dated.length > 1 ? (
        <section className="constitution-landing__figure" aria-labelledby="constitution-age-heading">
          <h2 id="constitution-age-heading">By age</h2>
          <Beeswarm
            title={`Half of these constitutions were enacted in ${halfSince(dated.map(({ value }) => value))} or later`}
            description="Each dot is one constitution, at the year it was enacted. Later amendments do not move it."
            source={source}
            notes={countries.some(({ slug }) => slug === COMPOSITE) ? <p>The United Kingdom is left out: its text here is a collection of laws from 1215 to 2013.</p> : undefined}
            measure="Year enacted"
            format={{ year: true }}
            radius={3}
            values={dated}
            population={{ count: total, name: "constitutions" }}
          />
        </section>
      ) : null}

      <section className="constitution-landing__figure" aria-labelledby="constitution-countries-heading">
        <h2 id="constitution-countries-heading">By country</h2>
        <CountryDirectory hrefPrefix="/constitution" countries={countries.map(({ slug, name, iso2 }) => ({ slug, name, iso2 }))} />
      </section>
    </>
  );
}
