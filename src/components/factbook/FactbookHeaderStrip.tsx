"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { SourceCard } from "@/components/sources/SourceCard";
import { CountryFlag } from "@/components/CountryFlag";
import { Plate } from "@/components/Plate";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { CountryTabBar } from "@/components/country/CountryTabBar";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { SourceText } from "@/components/editorial/SourceText";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import type { CountryBounds } from "@/lib/data/country-bounds";
import { formatGdp } from "@/lib/data/format-gdp";
import { formatPopulation } from "@/lib/i18n/presentation";
import { regimeMark } from "@/lib/country/regime-mark";
import type { FactSourceRef } from "@/lib/factbook/reconcile/fact-panel-model";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { FactbookLightbox, type LightboxImage } from "./FactbookLightbox";
import { Button } from "@/components/editorial/Button";

const MapExplorerModal = dynamic(() => import("./MapExplorerModal").then((module) => module.MapExplorerModal), { ssr: false });

interface FactbookHeaderStripProps {
  slug: string;
  countryName: string;
  /** EXP-029 — stored, source-backed official name forms (value + explicit
   *  publisher language tag). Empty → the row is omitted entirely; the
   *  English display name never fabricates a source form. */
  officialNameForms?: { value: string; languageTag: string }[];
  iso2: string | null;
  /** `LocatorMap`, drawn on the server: its shapes are no part of the page's scripts. */
  locator?: ReactNode;
  /** V-Dem's class, as stored, the record it comes from, and V-Dem's edition:
   *  the record's own date is the month of that release, not the year observed. */
  regime?: { value: string; source: FactSourceRef; edition: string | null } | null;
  /** The Factbook's form of government, in a line. The Almanac has its whole text. */
  governmentTypeLabel: string;
  jurisdictionStatus: JurisdictionStatusPresentation;
  population: number | null;
  gdp?: number | null;
  mapImages?: LightboxImage[];
  photos: LightboxImage[];
  /** With the bounds of the country, a button opens its interactive map;
   *  without them, the still maps when there are any. */
  bounds?: CountryBounds | null;
  /** True when NEXT_PUBLIC_MAPBOX_TOKEN is configured — enables the 3D toggle. */
  mapboxAvailable?: boolean;
  /** The resolver's population: its value opens the panel with every source. */
  populationResolver?: FactSourceRef | null;
  /** The same for GDP at purchasing power parity, in billions of dollars. */
  gdpResolver?: FactSourceRef | null;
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
  /** Says when a masthead figure was chosen between several sources. */
  reconciliationNotice?: ReactNode;
}

/** A masthead figure and its sources. Null, and the pair says so, when no source is on record. */
const figure = (label: string, value: string | null, source: FactSourceRef | null | undefined) =>
  value && source?.canonicalSourceId ? <SourceCard source={source} label={label} value={value} /> : value;

/**
 * The top every page of a country shares: its masthead, and the strip that
 * leads to its three pages. The Factbook page goes on with the record behind
 * the masthead: official names, status, how the figures were chosen, and the
 * maps and photographs.
 */
export function FactbookHeaderStrip({
  slug,
  countryName,
  officialNameForms = [],
  iso2,
  locator = null,
  regime = null,
  governmentTypeLabel,
  jurisdictionStatus,
  population,
  gdp,
  mapImages = [],
  photos,
  bounds = null,
  mapboxAvailable = false,
  populationResolver,
  gdpResolver,
  engravingSrc = null,
  engravingDarkSrc = null,
  heroArtKind = "engraving",
  heroCaption = null,
  heroDarkCaption = null,
  reconciliationNotice,
}: FactbookHeaderStripProps) {
  // The kind stays while the gallery closes, so its last picture is not swapped on the way out.
  const [gallery, setGallery] = useState<{ kind: "map" | "photos"; open: boolean }>({ kind: "photos", open: false });
  const [exploring, setExploring] = useState(false);
  const onFactbook = usePathname() === `/country/${slug}`;
  const exploreRef = useRef<HTMLButtonElement>(null);

  // The resolver's pick, when there is one: `population` and `gdp` are cache
  // columns that can lag it by a day. GDP facts are in billions of dollars.
  const people = populationResolver?.canonicalValueNumeric ?? population;
  const popStr = people == null ? null : formatPopulation(people);
  const gdpBillions = gdpResolver?.canonicalValueNumeric ?? null;
  const gdpStr = formatGdp(gdpBillions !== null ? gdpBillions * 1_000_000_000 : gdp);
  const mark = regimeMark(regime?.value);

  const closeMap = () => {
    setExploring(false);
    requestAnimationFrame(() => exploreRef.current?.focus());
  };
  const opens = [
    bounds ? (
      <Button key="map" ref={exploreRef} variant="text" size="sm" aria-label={`Explore the interactive map of ${countryName}`} onClick={() => setExploring(true)}>
        Interactive map
      </Button>
    ) : mapImages.length > 0 ? (
      <Button key="maps" variant="text" size="sm" aria-label={`Open ${mapImages.length} ${mapImages.length === 1 ? "map" : "maps"}`} onClick={() => setGallery({ kind: "map", open: true })}>
        {mapImages.length} {mapImages.length === 1 ? "map" : "maps"}
      </Button>
    ) : null,
    photos.length > 0 ? (
      <Button key="photos" variant="text" size="sm" aria-label={`Open ${photos.length} ${photos.length === 1 ? "photo" : "photos"}`} onClick={() => setGallery({ kind: "photos", open: true })}>
        {photos.length} {photos.length === 1 ? "photo" : "photos"}
      </Button>
    ) : null,
  ];

  const status = <JurisdictionStatusDisclosure status={jurisdictionStatus} />;
  const names = officialNameForms.map((form, i) => (
    <span key={`${form.languageTag}-${form.value}`}>
      {i > 0 ? ", " : null}
      <SourceText languageTag={form.languageTag}>{form.value}</SourceText>
    </span>
  ));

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
governmentTypeLabel ? <p>{governmentTypeLabel}</p> : null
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
          <StatPair label="Population" value={figure("Population", popStr, populationResolver)} />
          <StatPair label="GDP (PPP)" value={figure("GDP (PPP)", gdpStr, gdpResolver)} />
          {/* A place that is not a sovereign state says so before anything else is read about it. */}
          {jurisdictionStatus.includeInSovereignStateCounts ? null : <StatPair label="Status" value={status} />}
        </StatPairs>
      </CountryMasthead>

      <CountryTabBar slug={slug} name={countryName} mark={mark ?? undefined} ask />

      {onFactbook ? (
        <div className="page country-record">
          <DefinitionRows
            columns={2}
            rows={[
              ...(names.length > 0
                ? [{ term: names.length > 1 ? "Official names" : "Official name", value: <span className="country-record__name"><CountryFlag iso2={iso2} size={20} decorative />{" "}<span>{names}</span></span> }]
                : []),
              ...(jurisdictionStatus.includeInSovereignStateCounts ? [{ term: "Status", value: status }] : []),
              ...(reconciliationNotice ? [{ term: "Figures", value: reconciliationNotice }] : []),
              ...(opens.some(Boolean) ? [{ term: "Maps and photos", value: <span className="country-record__opens">{opens}</span> }] : []),
            ]}
          />
        </div>
      ) : null}

      {bounds && exploring ? <MapExplorerModal bounds={bounds} countryName={countryName} mapboxAvailable={mapboxAvailable} onClose={closeMap} /> : null}
      <FactbookLightbox
        open={gallery.open}
        mode={gallery.kind}
        images={gallery.kind === "map" ? mapImages : photos}
        initialIndex={0}
        onClose={() => setGallery(({ kind }) => ({ kind, open: false }))}
      />
    </>
  );
}
