import Link from "next/link";

import { CoverageMatrix } from "@/components/charts/world";
import { ConditionsMeasures } from "./ConditionsMeasures";
import { DataValueState } from "@/components/DataValueState";
import { DataTable, type Column } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Disclosure } from "@/components/editorial/Disclosure";
import { FigureSection } from "@/components/editorial/FigureSection";
import { EmptyState } from "@/components/editorial/Notice";
import { PageSection } from "@/components/editorial/PageSection";
import { PageHeader } from "@/components/PageHeader";
import { SectionNav } from "@/components/SectionNav";
import { InfoNote } from "@/components/sources/InfoNote";
import { formatChartValue } from "@/lib/charts/format";
import type { ConditionsDimension } from "@/lib/conditions/contract";
import type {
  ConditionsPublicCalculation,
  ConditionsPublicComponent,
  ConditionsPublicRelease,
} from "@/lib/conditions/public-release";
import {
  CONDITIONS_MEASURES,
  EARLIER_HDI_EDITION,
  editionInWords,
  heldFigures,
  measureFinding,
  releaseCountries,
  releaseGaps,
  seriesCode,
  sharedYear,
  yearInWords,
  yearsHeld,
  type ReleaseCountry,
} from "@/lib/conditions/reader";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { parseDataValueStatus } from "@/lib/data/value-state";
import { formatPublicDate } from "@/lib/i18n/presentation";
import {
  CIVICA_CALCULATION_COLUMN_LABEL,
  describeDisplayedValueOrigin,
} from "@/lib/provenance/publisher-attribution";

const ECONOMY = ["gdp_growth", "inflation", "unemployment"] as const;

const SECTIONS = [
  { id: "measures", label: "Measures" },
  { id: "coverage", label: "What is missing" },
  { id: "countries", label: "Countries" },
  { id: "release", label: "This release" },
];

/** The year the figures of a row share, or that they do not. Null where there is no figure. */
function rowYear({ alignmentStatus, referenceYear, components }: ConditionsPublicCalculation): string | null {
  if (alignmentStatus === "aligned") return String(referenceYear);
  const years = new Set(components.flatMap((component) => (component.nativeValue === null || component.referenceYear === null ? [] : [component.referenceYear])));
  return years.size === 0 ? null : years.size === 1 ? String([...years][0]) : "Different years";
}

/** Every series behind a measure: one entry for each publisher file the release read. */
function publisherOf(countries: readonly ReleaseCountry[], id: string): ConditionsPublicComponent | undefined {
  return countries.find(({ components }) => components[id])?.components[id];
}

function PublisherLink({ component }: { component: ConditionsPublicComponent }) {
  return <a href={component.licenseUrl}>{component.sourceName ?? component.sourceId}</a>;
}

/** The publisher's figure in its own unit, with its year unless the row says it once, or which kind of gap it is. */
function ComponentCell({ component, yearSaid }: { component: ConditionsPublicComponent | undefined; /** The heading or the row gives the year. */ yearSaid: boolean }) {
  if (!component) return <DataValueState status="missing" label="Not in this release" />;
  const measure = CONDITIONS_MEASURES.find(({ id }) => id === component.componentId);
  return (
    <>
      <DataValueState
        status={parseDataValueStatus(component.valueStatus)}
        reason={component.valueStatusReason}
      >
        {component.nativeValue === null ? "Not available" : formatChartValue(component.nativeValue, measure?.format)}
      </DataValueState>
      {component.nativeValue === null || component.referenceYear === null || yearSaid ? null : (
        <span className="conditions-year">{yearInWords(component)}</span>
      )}
    </>
  );
}

const isEconomic = (id: string) => ECONOMY.some((measure) => measure === id);

/** One measure as a column. Its unit is read from the stored figures, so the heading cannot name another. */
function componentColumn(countries: readonly ReleaseCountry[], id: string): Column<ReleaseCountry> {
  const component = publisherOf(countries, id);
  const year = isEconomic(id) ? null : sharedYear(countries, id);
  return {
    id,
    label: CONDITIONS_MEASURES.find((measure) => measure.id === id)?.label ?? id,
    meta: component ? [conditionsFigure(0, component.nativeUnit).qualifier, year].filter(Boolean).join(", ") : null,
    numeric: true,
    sortValue: ({ components }) => components[id]?.nativeValue ?? null,
    cell: ({ components, calculations }) => <ComponentCell component={components[id]} yearSaid={isEconomic(id) ? calculations.economic_stability?.alignmentStatus === "aligned" : year !== null} />,
  };
}

/** Civica's own position from 0 to 100, always under a heading that says whose number it is, on which scale, and from which figure. */
const positionColumn = (dimension: ConditionsDimension, from: string, year: string | null): Column<ReleaseCountry> => ({
  id: `${dimension}-position`,
  label: CIVICA_CALCULATION_COLUMN_LABEL,
  meta: ["0 to 100", from, year].filter(Boolean).join(", "),
  numeric: true,
  priority: 2,
  sortValue: ({ calculations }) => calculations[dimension]?.normalizedScore ?? null,
  cell: ({ calculations }) => {
    const calculation = calculations[dimension];
    if (!calculation) return <DataValueState status="missing" label="Not in this release" />;
    if (calculation.normalizedScore === null) return "Not calculated";
    return (
      <>
        {new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(calculation.normalizedScore)} / 100
        {year ? null : calculation.components.map((component) => <span key={component.componentId} className="conditions-year">{yearInWords(component)}</span>)}
      </>
    );
  },
});

const countryColumn: Column<ReleaseCountry> = {
  id: "country",
  label: "Country",
  sortValue: ({ name }) => name,
  cell: ({ slug, name }) => <Link href={`/country/${slug}`} prefetch={false}>{name}</Link>,
};

/**
 * The registered explanation of every Civica calculation in the release, so
 * the "Civica calculation" column always sits beside its formulas
 * (publisher-attribution/v1, CLM-020).
 */
function CivicaCalculationFormulas({
  calculations,
}: {
  calculations: readonly ConditionsPublicCalculation[];
}) {
  const transformationIds = [
    ...new Set(
      calculations.flatMap((calculation) =>
        calculation.scoreOrigin ? [calculation.scoreOrigin.transformationId] : [],
      ),
    ),
  ].sort();
  if (transformationIds.length === 0) return null;
  return (
    <>
      <p>
        Civica works out the 0 to 100 figures under &ldquo;{CIVICA_CALCULATION_COLUMN_LABEL}&rdquo; from
        each publisher&rsquo;s own value, which stands beside them:
      </p>
      <ul>
        {transformationIds.map((transformationId) => (
          <li key={transformationId}>
            {
              describeDisplayedValueOrigin({
                kind: "civica_calculation",
                transformationId,
              })?.explanation
            }
          </li>
        ))}
      </ul>
    </>
  );
}

export function ConditionsReleaseExplorer({
  release,
  continents = {},
}: {
  release: ConditionsPublicRelease | null;
  /** Continent by country slug, for the table of what is missing. */
  continents?: Readonly<Record<string, string | null>>;
}) {
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Civica Conditions" }]}
        titleId="conditions-title"
        title="Living conditions"
        description={
          <>
            Economic growth, inflation, unemployment, human development, and
            peace, each reported in its publisher&rsquo;s own units. These
            measures are separate from governance and are never combined into
            one score.
          </>
        }
      />
      {release === null ? (
        <div className="page">
          <EmptyState title="No versioned Conditions release is currently available." />
        </div>
      ) : (
        <Release release={release} continents={continents} />
      )}
    </>
  );
}

function Release({ release, continents }: { release: ConditionsPublicRelease; continents: Readonly<Record<string, string | null>> }) {
  const countries = releaseCountries(release);
  const scored = countries.filter(({ calculations }) => calculations.human_development || calculations.peace_security);
  const economies = countries.filter(({ calculations }) => calculations.economic_stability);
  const measures = CONDITIONS_MEASURES.map((measure) => {
    const figures = heldFigures(countries, measure.id);
    const publisher = publisherOf(countries, measure.id);
    return {
      id: measure.id,
      title: measureFinding(measure, figures, countries.length),
      about: measure.about,
      yearsNote: figures.length > 0 ? yearsHeld(figures) : undefined,
      hdiEditionNote: measure.id === "hdi" && figures.some(({ filed }) => filed) ? EARLIER_HDI_EDITION : undefined,
      sourceName: publisher ? (publisher.sourceName ?? publisher.sourceId) : undefined,
      sourceUrl: publisher?.licenseUrl,
      axis: measure.axis,
      format: measure.format,
      scale: measure.scale,
      drawTo: measure.drawTo,
      ramp: measure.ramp,
      center: measure.center,
      values: figures.map(({ key, name, value }) => {
        const group = continents[key];
        return group ? { key, name, value, group } : { key, name, value };
      }),
    };
  });

  return (
    <>
      <SectionNav items={SECTIONS} />
      <div className="page conditions-page">
        <PageSection id="measures" title="Measures">
          <ConditionsMeasures measures={measures} populationCount={countries.length} />
        </PageSection>

        <PageSection id="coverage" title="What is missing">
          <CoverageMatrix
            beside
            title={gapFinding(countries)}
            description={
              <p>
                Each number is how many countries of a continent have no figure
                in this release.
              </p>
            }
            about={
              <p>
                Zero means that none is missing. Continents are Civica&rsquo;s grouping.
              </p>
            }
            source="Counted by Civica from the figures in this release."
            unit="countries"
            groupLabel="Continent"
            {...releaseGaps(countries, continents)}
          />
        </PageSection>

        <PageSection id="countries" title="Countries">
          <FigureSection
            title={
              <>
                Growth, prices, and work{" "}
                <InfoNote label="Why there is no composite">
                  <p>
                    No composite published. Civica will not add these three into
                    one figure for economic stability until that figure has been
                    tested against many years.
                  </p>
                </InfoNote>
              </>
            }
          >
            <DataTable
              caption={`The economy, ${economies.length} countries`}
              rows={economies}
              rowKey={({ slug }) => slug}
              sort={{ by: "country", direction: "ascending" }}
              limit={{ rows: 20, noun: "countries", keep: true }}
              findCountry
              columns={[
                countryColumn,
                ...ECONOMY.map((id) => componentColumn(countries, id)),
                {
                  id: "year",
                  label: "Year",
                  numeric: true,
                  sortValue: ({ calculations }) => calculations.economic_stability && rowYear(calculations.economic_stability),
                  cell: ({ calculations }) => calculations.economic_stability && rowYear(calculations.economic_stability),
                },
              ]}
            />
          </FigureSection>
          <FigureSection
            title={
              <>
                Human development and peace{" "}
                <InfoNote label="How Civica calculates these figures">
                  <CivicaCalculationFormulas calculations={release.calculations} />
                </InfoNote>
              </>
            }
          >
            <DataTable
              caption={`Human development and peace, ${scored.length} countries`}
              rows={scored}
              rowKey={({ slug }) => slug}
              sort={{ by: "country", direction: "ascending" }}
              limit={{ rows: 20, noun: "countries", keep: true }}
              findCountry
              columns={[
                countryColumn,
                componentColumn(countries, "hdi"),
                positionColumn("human_development", "from the HDI", sharedYear(countries, "hdi")),
                componentColumn(countries, "global_peace_index"),
                positionColumn("peace_security", "from the peace index", sharedYear(countries, "global_peace_index")),
              ]}
            />
          </FigureSection>
        </PageSection>

        <PageSection id="release" title="This release">
          <DefinitionRows
            columns={2}
            rows={[
              { term: "Release", value: release.release.releaseId },
              { term: "Put together", value: formatPublicDate(release.release.createdAt, "long") },
              { term: "Method", value: <Link href="/civica-conditions/methodology">{release.release.methodologyVersion}</Link> },
              { term: "Manifest", value: release.release.manifestSha256.slice(0, 12), note: "The first twelve characters of its checksum" },
            ]}
          />
          <Disclosure summary="The publisher’s series behind each measure" meta={`${CONDITIONS_MEASURES.length}`}>
            <DataTable
              caption="Series, editions, and terms"
              captionHidden
              narrow="stack"
              rows={CONDITIONS_MEASURES.flatMap(({ id, label }) => {
                const component = publisherOf(countries, id);
                return component ? [{ id, label, component }] : [];
              })}
              rowKey={({ id }) => id}
              columns={[
                { id: "measure", label: "Measure", cell: ({ label }) => label },
                { id: "publisher", label: "Publisher and terms", cell: ({ component }) => <PublisherLink component={component} /> },
                { id: "series", label: "Series", cell: ({ component }) => seriesCode(component.indicatorId) ?? "The index itself" },
                { id: "edition", label: "Edition read", cell: ({ component }) => editionInWords(component.upstreamRelease) },
              ]}
            />
          </Disclosure>
          <Disclosure summary="How many calculations the release holds" meta={`${release.calculations.length}`}>
            <DataTable
              caption="Calculations by condition, counted from the stored release"
              rows={release.coverage}
              rowKey={(coverage) => coverage.dimension}
              columns={[
                { id: "condition", label: "Condition", cell: (coverage) => DIMENSION_LABEL[coverage.dimension] },
                { id: "calculations", label: "Calculations", numeric: true, cell: (coverage) => coverage.calculations },
                { id: "aligned", label: "One year", numeric: true, cell: (coverage) => coverage.aligned },
                { id: "scored", label: "With a 0 to 100 figure", numeric: true, cell: (coverage) => coverage.scored },
                { id: "mixed", label: "Different years, refused", numeric: true, priority: 2, cell: (coverage) => coverage.mixedYearRefused },
                { id: "missing", label: "A figure missing", numeric: true, priority: 2, cell: (coverage) => coverage.missingComponent },
              ]}
            />
          </Disclosure>
          <p className="conditions-codebook">
            <Link href="/civica-conditions/methodology">
              Read the codebook and what can be reproduced
            </Link>
          </p>
        </PageSection>
      </div>
    </>
  );
}

const DIMENSION_LABEL: Record<ConditionsDimension, string> = {
  human_development: "Human development",
  peace_security: "Peace & security",
  economic_stability: "Economic stability",
};

/** Which measures cover most countries, and which leave most out. */
function gapFinding(countries: readonly ReleaseCountry[]): string {
  const held = (id: string) => heldFigures(countries, id).length;
  const economy = Math.min(...ECONOMY.map(held));
  const other = Math.max(...["hdi", "global_peace_index"].map(held));
  return other < economy
    ? `Growth, prices, and work cover at least ${economy} countries; human development and peace no more than ${other}`
    : "Where this release has no figure";
}
