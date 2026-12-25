import type { ReactNode } from "react";
import { SourceCard } from "@/components/sources/SourceCard";
import { Plate } from "@/components/Plate";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { CountryTabBar } from "@/components/country/CountryTabBar";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import { formatGdp } from "@/lib/data/format-gdp";
import { formatPopulation } from "@/lib/i18n/presentation";
import { regimeMark } from "@/lib/country/regime-mark";
import { publisherWords } from "@/lib/factbook/reconcile/reader-language";
import type { FactSourceRef } from "@/lib/factbook/reconcile/fact-panel-model";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";

export interface MastheadFigure {
  value: string;
  source: FactSourceRef;
}

interface FactbookHeaderStripProps {
  slug: string;
  countryName: string;
  /** `LocatorMap`, drawn on the server: its shapes are no part of the page's scripts. */
  locator?: ReactNode;
  /** V-Dem's class, as stored, the record it comes from, and V-Dem's edition:
   *  the record's own date is the month of that release, not the year observed. */
  regime?: { value: string; source: FactSourceRef; edition: string | null } | null;
  /** The Factbook's form of government, in a line. The Almanac has its whole text. */
  governmentTypeLabel: string;
  /** Who stands at the top and what the legislature is, from the same source. */
  system?: string;
  jurisdictionStatus: JurisdictionStatusPresentation;
  population: number | null;
  gdp?: number | null;
  /** The resolver's population: its value opens the panel with every source. */
  populationResolver?: FactSourceRef | null;
  /** The same for GDP at purchasing power parity, in billions of dollars. */
  gdpResolver?: FactSourceRef | null;
  /** Whose dollars: "in 2021 dollars". The figure per person in the record below counts others. */
  gdpBasis?: string | null;
  /** Area and life expectancy as the page prints them, with their sources. */
  area?: MastheadFigure | null;
  lifeExpectancy?: MastheadFigure | null;
  /** The country's landmark art, shown as a framed plate. Set only when the
   *  file exists. */
  engravingSrc?: string | null;
  /** Optional dark-mode version of `engravingSrc`, swapped in by theme. */
  engravingDarkSrc?: string | null;
  /** What the plate calls the picture. All of them are AI-assisted. */
  heroArtKind?: "engraving" | "photographic" | "watercolor";
  /** What the art depicts, e.g. "Mount Fuji with a five-storied pagoda". The
   *  plate discloses what kind of picture it is with or without this. */
  heroCaption?: string | null;
  /** Optional dark-mode caption when the dark engraving depicts a different scene. */
  heroDarkCaption?: string | null;
}

/** A masthead figure and its sources. Null, and the pair says so, when no source is on record. */
const figure = (label: string, value: string | null, source: FactSourceRef | null | undefined, unit?: string) =>
  value && source?.canonicalSourceId ? <SourceCard source={source} label={label} value={value} unit={unit} /> : value && unit ? `${value} ${unit}` : value;

/** Said under a figure that is not of today: a country no publisher has measured has only a forecast. */
const forecast = (source: FactSourceRef | null | undefined) => (source?.isForecast ? `${publisherWords(source.canonicalSourceId ?? "").name} ${source.when?.startsWith("forecast") ? source.when : `forecast for ${source.when}`}` : undefined);

/**
 * The top every page of a country shares: its masthead, and the strip that
 * leads to its three pages. Official names, status, and the maps and
 * photographs are in the record that opens the first page.
 */
export function FactbookHeaderStrip({
  slug,
  countryName,
  locator = null,
  regime = null,
  governmentTypeLabel,
  system = "",
  jurisdictionStatus,
  area = null,
  lifeExpectancy = null,
  population,
  gdp,
  populationResolver,
  gdpResolver,
  gdpBasis = null,
  engravingSrc = null,
  engravingDarkSrc = null,
  heroArtKind = "engraving",
  heroCaption = null,
  heroDarkCaption = null,
}: FactbookHeaderStripProps) {
  // The resolver's pick, when there is one: `population` and `gdp` are cache
  // columns that can lag it by a day. GDP facts are in billions of dollars.
  const people = populationResolver?.canonicalValueNumeric ?? population;
  const popStr = people == null ? null : formatPopulation(people);
  const gdpBillions = gdpResolver?.canonicalValueNumeric ?? null;
  const gdpStr = formatGdp(gdpBillions !== null ? gdpBillions * 1_000_000_000 : gdp);
  const mark = regimeMark(regime?.value);

  const status = <JurisdictionStatusDisclosure status={jurisdictionStatus} />;
  return (
    <>
      <CountryMasthead
        name={countryName}
        breadcrumbs={[{ label: "Countries", href: "/country" }, { label: countryName }]}
        classed={
          mark && regime
            ? {
                label: <SourceCard source={regime.source} label="Regime" value={mark.label} />,
                color: mark.color,
                round: mark.round,
                by: ["V-Dem", regime.edition].filter(Boolean).join(", "),
              }
            : undefined
        }
        summary={
          governmentTypeLabel || system ? (
            <p>
              {governmentTypeLabel ? `${governmentTypeLabel}${system ? ". " : ""}` : null}
              {system} <span className="masthead__by">CIA World Factbook, January 2026</span>
            </p>
          ) : null
        }
        locator={locator}
        plate={
          engravingSrc ? (
            <Plate
              src={engravingSrc}
              darkSrc={engravingDarkSrc}
              caption={heroCaption}
              darkCaption={heroDarkCaption}
              kind={heroArtKind === "photographic" ? "image" : "illustration"}
            />
          ) : null
        }
      >
        <StatPairs>
          <StatPair label="Population" value={figure("Population", popStr, populationResolver)} note={forecast(populationResolver)} />
          {area ? <StatPair label="Area" value={figure("Area", area.value, area.source, "km²")} /> : null}
          <StatPair label="GDP (PPP)" value={figure("GDP (PPP)", gdpStr, gdpResolver)} note={[forecast(gdpResolver) ?? gdpResolver?.when, gdpBasis].filter(Boolean).join(", ")} />
          {lifeExpectancy ? <StatPair label="Life expectancy" value={figure("Life expectancy", lifeExpectancy.value, lifeExpectancy.source, "years")} /> : null}
          {/* A place that is not a sovereign state says so before anything else is read about it. */}
          {jurisdictionStatus.includeInSovereignStateCounts ? null : <StatPair label="Status" value={status} />}
        </StatPairs>
      </CountryMasthead>

      <CountryTabBar slug={slug} name={countryName} mark={mark ?? undefined} ask />
    </>
  );
}
