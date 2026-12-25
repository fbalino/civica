import { IntentLink } from "@/components/IntentLink";

import { SourceDot } from "@/components/SourceDot";
import { Beeswarm } from "@/components/charts/distribution";
import { CountryDirectory } from "@/components/country/CountryDirectory";
import { FigureSection } from "@/components/editorial/FigureSection";
import { joinWords } from "@/lib/charts";
import { getTopicLabel, getTopicTaxonomy } from "@/lib/constitute/topics";
import { FEATURED_TOPICS } from "@/lib/constitution/featured-topics";
import { constitutionReaderPath, DEFAULT_MAX_SLUGS } from "@/lib/constitution/slugs";
import type { TopicStarts } from "@/lib/db/queries-constitution";
import type { IndexedConstitutionCountry } from "@/lib/db/queries-constitution-index";
import directory from "@/lib/jurisdictions/directory.generated.json";
import { inSentence } from "@/lib/text/place-in-sentence";
import { OpenConstitution } from "./OpenConstitution";

interface ConstitutionLandingProps {
  countries: IndexedConstitutionCountry[];
  /** The countries each question opens on. */
  starts: TopicStarts;
  sourceRetrievedAt: Date | string | null;
}

/** The publisher joins laws from 1215 on into one British text, which has no year of its own. */
const COMPOSITE = "united-kingdom";

function halfSince(years: readonly number[]): number {
  const sorted = [...years].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** What a reader finds under the search: when the texts date from, a question across countries, and every country. */
export function ConstitutionLanding({ countries, starts, sourceRetrievedAt }: ConstitutionLandingProps) {
  const total = countries.length;
  const topicCount = new Set(getTopicTaxonomy().leaves.map(({ key }) => key)).size;
  const dated = countries.flatMap(({ slug, name, year }) => (year === null || slug === COMPOSITE ? [] : [{ key: slug, name, value: year }]));
  const questions = FEATURED_TOPICS.flatMap((key) => {
    const from = starts.get(key) ?? [];
    return from.length > 0 ? [{ key, from }] : [];
  });
  const source = (
    <>
      Constitute Project, CC BY-NC 3.0 <SourceDot source="constitute_project" retrievedAt={sourceRetrievedAt} />
    </>
  );
  return (
    <>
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

      {questions.length > 0 ? (
        <section className="constitution-landing__figure" aria-labelledby="constitution-topics-heading">
          <h2 id="constitution-topics-heading">By topic</h2>
          <FigureSection
            title="One question, several answers side by side"
            notes={
              <p>
                Each opens on the most populous countries with a passage on it in Civica&rsquo;s index. There you can set any {DEFAULT_MAX_SLUGS} side by
                side, on {topicCount} topics.
              </p>
            }
          >
            <ul className="constitution-landing__topics">
              {questions.map(({ key, from }) => (
                <li key={key}>
                  <IntentLink href={constitutionReaderPath(from.map(({ slug }) => slug), { topic: key })}>
                    {getTopicLabel(key)}
                    <span>{joinWords(from.map(({ name }) => inSentence(name))).replace(/^the /, "The ")}</span>
                  </IntentLink>
                </li>
              ))}
            </ul>
          </FigureSection>
        </section>
      ) : null}

      <section className="constitution-landing__figure" id="countries" aria-labelledby="constitution-countries-heading">
        <h2 id="constitution-countries-heading">By country</h2>
        <div className="constitution-landing__open">
          <OpenConstitution without={directory.rows.flatMap(({ slug }) => (countries.some((country) => country.slug === slug) ? [] : [slug]))} />
        </div>
        <CountryDirectory hrefPrefix="/constitution" countries={countries.map(({ slug, name, iso2 }) => ({ slug, name, iso2 }))} />
      </section>
    </>
  );
}
