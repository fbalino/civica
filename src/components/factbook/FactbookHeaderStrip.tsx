"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { SourceCard } from "@/components/sources/SourceCard";
import { CountryFlag } from "@/components/CountryFlag";
import { Plate } from "@/components/Plate";
import { LocatorMap } from "@/components/charts/world/LocatorMap";
import { CountryMasthead } from "@/components/country/CountryMasthead";
import { StatPair, StatPairs } from "@/components/country/StatPair";
import { SourceText } from "@/components/editorial/SourceText";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import type { CountryBounds } from "@/lib/data/country-bounds";
import { formatGdp } from "@/lib/data/format-gdp";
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
  iso3: string | null;
  /** V-Dem's class, as stored, the record it comes from, and V-Dem's edition:
   *  the record's own date is the month of that release, not the year observed. */
  regime?: { value: string; source: FactSourceRef; edition: string | null } | null;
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
  reconciliationNotice?: React.ReactNode;
  /** The post-hero navigation row — the 3-tab <CountryTabBar> on the unified
   *  /country/[slug] page (Factbook · Civica Data · Constitution). */
  nav?: React.ReactNode;
}

function formatPop(n: number | null): string | null {
  if (n == null) return null;
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toLocaleString("en-US");
}

function splitGovernmentTypeLabel(label: string): {
  value: string;
  note: string | null;
} {
  const [value, ...noteParts] = label.split(";").map((part) => part.trim());
  const note = noteParts.join("; ").trim();
  return {
    value: value || label,
    note: note || null,
  };
}

/** A masthead figure and its sources. Null, and the pair says so, when no source is on record. */
const figure = (label: string, value: string | null, source: FactSourceRef | null | undefined) =>
  value && source?.canonicalSourceId ? <SourceCard source={source} label={label} value={value} /> : value;

/**
 * Brings a country's records to its masthead, with what opens from it: the
 * interactive map and the photographs.
 */
export function FactbookHeaderStrip({
  countryName,
  officialNameForms = [],
  iso2,
  iso3,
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
  nav,
}: FactbookHeaderStripProps) {
  const [gallery, setGallery] = useState<"map" | "photos" | null>(null);
  const [exploring, setExploring] = useState(false);
  const exploreRef = useRef<HTMLButtonElement>(null);

  // The resolver's pick, when there is one: `population` and `gdp` are cache
  // columns that can lag it by a day. GDP facts are in billions of dollars.
  const popStr = formatPop(populationResolver?.canonicalValueNumeric ?? population);
  const gdpBillions = gdpResolver?.canonicalValueNumeric ?? null;
  const gdpStr = formatGdp(gdpBillions !== null ? gdpBillions * 1_000_000_000 : gdp);
  const government = splitGovernmentTypeLabel(governmentTypeLabel);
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
      <Button key="maps" variant="text" size="sm" aria-label={`Open ${mapImages.length} ${mapImages.length === 1 ? "map" : "maps"}`} onClick={() => setGallery("map")}>
        {mapImages.length} {mapImages.length === 1 ? "map" : "maps"}
      </Button>
    ) : null,
    photos.length > 0 ? (
      <Button key="photos" variant="text" size="sm" aria-label={`Open ${photos.length} ${photos.length === 1 ? "photo" : "photos"}`} onClick={() => setGallery("photos")}>
        {photos.length} {photos.length === 1 ? "photo" : "photos"}
      </Button>
    ) : null,
  ];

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
          government.value ? (
            <p>
              {government.value}
              {government.note ? `; ${government.note}` : null}
            </p>
          ) : null
        }
        locator={
          <>
            <LocatorMap iso3={iso3} name={countryName} />
            {opens.some(Boolean) ? <div className="masthead__opens">{opens}</div> : null}
          </>
        }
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
        <p className="masthead__official">
          <CountryFlag iso2={iso2} size={20} decorative />
          {officialNameForms.length > 0 ? (
            <span>
              <span className="masthead__by">Official name{officialNameForms.length > 1 ? "s" : ""}: </span>
              {officialNameForms.map((form, i) => (
                <span key={`${form.languageTag}-${form.value}`}>
                  {i > 0 ? ", " : null}
                  <SourceText languageTag={form.languageTag}>{form.value}</SourceText>
                </span>
              ))}
            </span>
          ) : null}
        </p>
        <StatPairs>
          <StatPair label="Population" value={figure("Population", popStr, populationResolver)} />
          <StatPair label="GDP (PPP)" value={figure("GDP (PPP)", gdpStr, gdpResolver)} />
          <StatPair label="Status" value={<JurisdictionStatusDisclosure status={jurisdictionStatus} placement="hero" />} />
        </StatPairs>
        {reconciliationNotice ? <p className="masthead__notice">{reconciliationNotice}</p> : null}
      </CountryMasthead>

      {nav}

      {bounds && exploring ? <MapExplorerModal bounds={bounds} countryName={countryName} mapboxAvailable={mapboxAvailable} onClose={closeMap} /> : null}
      <FactbookLightbox
        open={gallery !== null}
        mode={gallery ?? "photos"}
        images={gallery === "map" ? mapImages : photos}
        initialIndex={0}
        onClose={() => setGallery(null)}
      />
    </>
  );
}
