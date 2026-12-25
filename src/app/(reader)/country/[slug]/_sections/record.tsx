import Link from "next/link";
import type { ReactNode } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import { CountryPictures } from "./CountryPictures";
import { DefinitionRows, type DefinitionRow } from "@/components/editorial/DefinitionRows";
import { SourceText } from "@/components/editorial/SourceText";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import { SourceCard } from "@/components/sources/SourceCard";
import { comparisonId, SourceComparison } from "@/components/sources/SourceComparison";
import { SourceMark } from "@/components/sources/SourceMark";
import { SourceLine } from "@/components/sources/SourceNotes";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { fieldOf } from "@/lib/country/factbook-government";
import type { CountryBounds } from "@/lib/data/country-bounds";
import type { LightboxImage } from "@/components/factbook/FactbookLightbox";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import type { Cite } from "./notes";

/** The figures the record opens with, in reading order. */
const FIGURES = [
  ["population_total", "Population"],
  ["area_total_km2", "Area", "km²"],
  ["gdp_per_capita_usd", "GDP per person"],
  ["life_expectancy_years", "Life expectancy", "years"],
  ["urbanization_rate", "Living in cities"],
  ["unemployment_rate_pct", "Unemployment"],
  ["world_bank_income_group", "Income group"],
] as const satisfies readonly (readonly [key: string, term: string, unit?: string])[];

export const RECORD_FACT_KEYS: readonly string[] = FIGURES.map(([key]) => key);

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export function recordSection({ name, iso2, officialNames, status, government, sentence, people, facts, panels, compared, method, pictures }: {
  name: string;
  iso2: string | null;
  officialNames: readonly { value: string; languageTag: string }[];
  status: JurisdictionStatusPresentation;
  government: unknown;
  sentence: string;
  /** The population as the sentence prints it. It is a reconciled figure, so it opens its sources. */
  people: string | null;
  facts: Readonly<Record<string, ResolverOutput>>;
  panels: ReadonlyMap<string, FactSourcePanel>;
  /** Facts with a full comparison further down. */
  compared: ReadonlySet<string>;
  method: string;
  pictures: { bounds: CountryBounds | null; mapImages: readonly LightboxImage[]; photos: readonly LightboxImage[]; has3D: boolean };
}, cite: Cite): ReactNode {
  const independence = fieldOf(government, "Independence");
  const cited = <SourceMark notes={cite("cia")} />;
  const figures = FIGURES.flatMap(([key, term, unit]): DefinitionRow[] => {
    const output = facts[key];
    const panel = panels.get(key);
    const shown = panel?.rows.find(({ role }) => role === "shown");
    // A total of zero is a rounded one (the Holy See's area): the Almanac prints it with its parts.
    if (!output?.canonical || !panel || !shown || output.canonical.factValueNumeric === 0) return [];
    const href = compared.has(key) ? `#${comparisonId(key)}` : undefined;
    return [
      {
        term,
        value: (
          <>
            <SourceCard source={factSourceRefOf(output, key)} label={term} value={shown.display} href={href} />{unit ? ` ${unit}` : null} <span className="country-record__when">{[shown.publisher, shown.year].filter(Boolean).join(", ")}</span>
          </>
        ),
        note: panel.comparison.sources > 1 ? <SourceComparison panel={panel} size="inline" href={href} gapMark={panel.comparison.differs ? <SourceMark notes={cite("gap")} /> : undefined} /> : undefined,
      },
    ];
  });
  const rows: DefinitionRow[] = [
    ...(officialNames.length > 0
      ? [
          {
            term: officialNames.length > 1 ? "Official names" : "Official name",
            value: (
              <span className="country-record__name">
                <CountryFlag iso2={iso2} size={20} decorative />{" "}
                <span className="country-record__names">
                  {officialNames.map(({ value, languageTag }) => (
                    <SourceText key={`${languageTag}-${value}`} languageTag={languageTag}>{value}</SourceText>
                  ))}
                </span>
              </span>
            ),
          },
        ]
      : []),
    ...(status.includeInSovereignStateCounts ? [{ term: "Status", value: <JurisdictionStatusDisclosure status={status} /> }] : []),
    ...(independence ? [{ term: "Independence", value: <>{sentenceCase(independence.split(/;\s/)[0])}{cited}</> }] : []),
    ...(pictures.bounds || pictures.mapImages.length + pictures.photos.length > 0 ? [{ term: "Maps and photos", value: <CountryPictures name={name} {...pictures} /> }] : []),
    ...figures,
  ];
  return (
    <section className="country-record" aria-label={`${name} in brief`}>
      <p className="country-record__lead">
        {people && facts.population_total?.canonical ? (
          <>
            {sentence.slice(0, sentence.indexOf(people))}
            <SourceCard source={factSourceRefOf(facts.population_total, "population_total")} label="Population" value={people} href={compared.has("population_total") ? `#${comparisonId("population_total")}` : undefined} />
            {sentence.slice(sentence.indexOf(people) + people.length)}
          </>
        ) : (
          sentence
        )}
        {cited}
      </p>
      <DefinitionRows columns={2} rows={rows} />
      <div className="country-record__method">
        <SourceLine notes={cite("cia", ...(figures.length > 0 && [...compared].some((key) => RECORD_FACT_KEYS.includes(key) && panels.get(key)?.comparison.differs) ? (["gap"] as const) : []))} />
        {figures.some(({ note }) => note) ? (
          <p>
            Figures held by several publishers are chosen by <Link href="/country/methodology/reconciliation">Civica’s methodology, {method}</Link>. Select a figure to see every source.
          </p>
        ) : null}
      </div>
    </section>
  );
}
