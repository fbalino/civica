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
import { factTitle } from "@/lib/factbook/reconcile/fact-format";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import { projectionBeside } from "@/lib/factbook/reconcile/publisher-projections";
import type { ResolverOutput } from "@/lib/factbook/reconcile/types";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { regimeYearWords } from "@/lib/atlas/layer-edition";
import { MISSING_CLASSES_NOTE, missingFromRecord, regimeDefinition } from "@/lib/country/regime-definitions";
import { NO_REGIME_CLASS, regimeMark } from "@/lib/country/regime-mark";
import { daysAsHere, firstClause } from "@/lib/country/dates";
import { capital } from "@/lib/text/case";
import { noteOfSource, type Cite, type NoteKey } from "./notes";

/** The figures the record opens with, in reading order. Their names come from `factTitle`. */
export const RECORD_FACT_KEYS: readonly string[] = [
  "population_total",
  "area_total_km2",
  "gdp_per_capita_usd",
  "life_expectancy_years",
  "urbanization_rate",
  "unemployment_rate_pct",
  "world_bank_income_group",
];

/**
 * "World Bank, 2025, in current international dollars", or "IMF, forecast for
 * 2031". A forecast never passes for a figure of today, and a figure that
 * publishers count differently says how this one is counted.
 */
const saidBy = ({ sourceId, publisher, year, when, isProjected, projection, basis }: FactSourcePanel["rows"][number]) =>
  [publisher, isProjected ? (when.startsWith("forecast") ? when : `forecast for ${when}`) : year, projectionBeside(projection, sourceId), basis].filter(Boolean).join(", ");

export interface OfficialNames {
  names: readonly { value: string; languageTag: string | null }[];
  source: "cia" | "wikidata";
}

export function recordSection({ name, iso2, iso3, official, status, government, sentence, people, facts, panels, compared, method, pictures }: {
  name: string;
  iso2: string | null;
  iso3: string | null;
  official: OfficialNames | null;
  status: JurisdictionStatusPresentation;
  government: unknown;
  /** `ofFactbook`: it says something only the Factbook prints, such as the capital. */
  sentence: { text: string; ofFactbook: boolean };
  /** The population as the sentence prints it. It is a reconciled figure, so it opens its sources. */
  people: string | null;
  facts: Readonly<Record<string, ResolverOutput>>;
  panels: ReadonlyMap<string, FactSourcePanel>;
  /** Facts with a full comparison further down. */
  compared: ReadonlySet<string>;
  method: string;
  pictures: { bounds: CountryBounds | null; mapImages: readonly LightboxImage[]; photos: readonly LightboxImage[]; has3D: boolean };
}, cite: Cite): ReactNode {
  const used = new Set<NoteKey>();
  // The line under the record names every publisher a mark in it points to.
  const marked = (...keys: NoteKey[]) => {
    for (const key of keys) used.add(key);
    return <SourceMark notes={cite(...keys)} />;
  };
  const population = facts.population_total?.canonical;
  const lead = (
    <p className="country-record__lead">
      {people && population ? (
        <>
          {sentence.text.slice(0, sentence.text.indexOf(people))}
          <span className="country-record__figure">
            <SourceCard source={factSourceRefOf(facts.population_total, "population_total")} label="Population" value={people} mark={!panels.has("population_total")} href={compared.has("population_total") ? `#${comparisonId("population_total")}` : undefined} />
            {marked(noteOfSource(population.sourceId))}
          </span>
          {sentence.text.slice(sentence.text.indexOf(people) + people.length)}
        </>
      ) : (
        sentence.text
      )}
      {sentence.ofFactbook ? marked("cia") : null}
    </p>
  );
  /** V-Dem's class with its year and its meaning, or that a state has none on record. */
  const regimeRow = (): DefinitionRow[] => {
    const output = facts.vdem_row;
    const mark = regimeMark(output?.canonical?.factValue);
    if (output?.canonical && mark) {
      return [
        {
          term: "Regime",
          value: (
            <>
              <SourceCard source={factSourceRefOf(output, "vdem_row")} label="Regime" value={mark.label} /> <span className="country-record__when">V-Dem’s class for {regimeYearWords(output.canonical)}</span>
              {marked("regimes")}
            </>
          ),
          note: regimeDefinition(output.canonical.factValue),
        },
      ];
    }
    if (!status.includeInSovereignStateCounts) return [];
    return [{ term: "Regime", value: NO_REGIME_CLASS, note: missingFromRecord(iso3) ? MISSING_CLASSES_NOTE : undefined }];
  };
  const independence = fieldOf(government, "Independence");
  const rows: DefinitionRow[] = [
    ...(official
      ? [
          {
            term: official.names.length > 1 ? "Official names" : "Official name",
            value: (
              <span className="country-record__name">
                <CountryFlag iso2={iso2} size={20} decorative />{" "}
                <span className="country-record__names">
                  {official.names.map(({ value, languageTag }, i) => (
                    <span key={value}>
                      {languageTag ? <SourceText languageTag={languageTag}>{value}</SourceText> : value}
                      {i === official.names.length - 1 ? marked(official.source) : null}
                    </span>
                  ))}
                </span>
              </span>
            ),
          },
        ]
      : []),
    ...(status.includeInSovereignStateCounts ? [{ term: "Status", value: <JurisdictionStatusDisclosure status={status} /> }] : []),
    ...regimeRow(),
    ...(independence ? [{ term: "Independence", value: <>{capital(daysAsHere(firstClause(independence)))}{marked("cia")}</> }] : []),
    ...(pictures.bounds || pictures.mapImages.length + pictures.photos.length > 0 ? [{ term: "Maps and photos", value: <CountryPictures name={name} {...pictures} /> }] : []),
    ...RECORD_FACT_KEYS.flatMap((key): DefinitionRow[] => {
      const term = factTitle(key);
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
              <SourceCard source={factSourceRefOf(output, key)} label={term} value={shown.display} unit={panel.comparison.unit} mark={false} href={href} /> <span className="country-record__when">{saidBy(shown)}</span>
              {marked(noteOfSource(output.canonical.sourceId))}
            </>
          ),
          note: <SourceComparison panel={panel} size="inline" href={href} gapMark={panel.comparison.differs ? marked("gap") : undefined} />,
        },
      ];
    }),
  ];
  return (
    <section className="country-record" aria-label={`${name} in brief`}>
      {lead}
      <DefinitionRows columns={2} rows={rows} />
      <div className="country-record__method">
        <SourceLine
          notes={cite(...used)}
          about={
            [...compared].some((key) => RECORD_FACT_KEYS.includes(key)) ? (
              <p>
                When several publishers report the same indicator, Civica reconciles them using a fixed source-priority and freshness rule (
                <Link href="/country/methodology/reconciliation#how-civica-chooses">reconciliation methodology {method}</Link>). Select any figure to inspect every underlying record, its edition, and why the displayed value was chosen.
              </p>
            ) : undefined
          }
          aboutLabel="About these figures"
        />
      </div>
    </section>
  );
}
