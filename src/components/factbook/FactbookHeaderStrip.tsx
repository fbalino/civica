"use client";

import { useState, type CSSProperties } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { Plate } from "@/components/Plate";
import { Breadcrumbs } from "@/components/editorial/Breadcrumbs";
import { SourceText } from "@/components/editorial/SourceText";
import { JurisdictionStatusDisclosure } from "@/components/jurisdiction/JurisdictionStatusDisclosure";
import type { CountryBounds } from "@/lib/data/country-bounds";
import { formatGdp } from "@/lib/data/format-gdp";
import { classifyGovernment } from "@/lib/data/government-category";
import type { FactSourceRef } from "@/lib/factbook/reconcile/fact-panel-model";
import type { JurisdictionStatusPresentation } from "@/lib/jurisdictions/status-presentation";
import { posterLines } from "@/lib/text/poster";
import { CountryMapTile } from "./CountryMapTile";
import { FactbookLightbox, type LightboxImage } from "./FactbookLightbox";
import { FactValueDot } from "./FactValueDot";

interface FactbookHeaderStripProps {
  slug: string;
  countryName: string;
  /** EXP-029 — stored, source-backed official name forms (value + explicit
   *  publisher language tag). Empty → the row is omitted entirely; the
   *  English display name never fabricates a source form. */
  officialNameForms?: { value: string; languageTag: string }[];
  iso2: string | null;
  governmentTypeLabel: string;
  jurisdictionStatus: JurisdictionStatusPresentation;
  population: number | null;
  gdp?: number | null;
  mapImages?: LightboxImage[];
  photos: LightboxImage[];
  /** Country bounding box + centroid (from country-bounds). When present, the
   *  masthead "Map" tile becomes a live interactive Civica map (opening the Map
   *  Explorer modal); absent → the static locator-image tile is used. */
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

/** One masthead figure. Without a value it says so; it is never left out. */
function MastheadFact({
  label,
  value,
  source,
}: {
  label: string;
  value: string | null;
  source: FactSourceRef | null | undefined;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value ?? "No source"}
        {value && source?.canonicalSourceId ? (
          <FactValueDot source={source} factLabel={label} ariaLabel={`${label} ${value}, see sources`} />
        ) : null}
      </dd>
    </div>
  );
}

/** A square of the masthead that opens the maps or the photographs. */
function GalleryTile({ label, count, noun, image, onOpen }: {
  label: string;
  count: number;
  noun: string;
  image: LightboxImage | undefined;
  onOpen: () => void;
}) {
  const plural = `${count} ${noun}${count === 1 ? "" : "s"}`;
  return (
    <button type="button" className="factbook-hero-box" disabled={count === 0} onClick={onOpen}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.src} alt="" loading="lazy" />
      ) : (
        <span className="factbook-hero-box-empty">No {noun}s yet</span>
      )}
      <span className="label-strip">
        {label}
        {count > 0 ? <span className="factbook-hero-box-count"> {plural}</span> : null}
      </span>
    </button>
  );
}

/**
 * The top of every country page: the name as large as its column allows, how
 * the country is governed, where it lies, and its picture on a plate. The page
 * stays neutral; the one colour is the small mark beside the form of government.
 */
export function FactbookHeaderStrip({
  countryName,
  officialNameForms = [],
  iso2,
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

  // The resolver's pick, when there is one: `population` and `gdp` are cache
  // columns that can lag it by a day. GDP facts are in billions of dollars.
  const popStr = formatPop(populationResolver?.canonicalValueNumeric ?? population);
  const gdpBillions = gdpResolver?.canonicalValueNumeric ?? null;
  const gdpStr = formatGdp(gdpBillions !== null ? gdpBillions * 1_000_000_000 : gdp);
  const government = splitGovernmentTypeLabel(governmentTypeLabel);
  const { lines, ems } = posterLines(countryName);

  return (
    <>
      <section aria-label="Country header" className={`masthead${engravingSrc ? "" : " masthead--no-plate"}`}>
        <Breadcrumbs items={[{ label: "Countries", href: "/country" }, { label: countryName }]} />

        <div className="masthead__name">
          <h1 style={{ "--name-ems": ems, "--name-lines": lines.length } as CSSProperties}>
            {lines.map((line, i) => (
              <span key={line}>
                {line}
                {i < lines.length - 1 ? " " : null}
              </span>
            ))}
          </h1>
        </div>

        {engravingSrc ? (
          <Plate
            src={engravingSrc}
            darkSrc={engravingDarkSrc}
            caption={heroCaption}
            darkCaption={heroDarkCaption}
            kind={heroArtKind === "photographic" ? "image" : "illustration"}
          />
        ) : null}

        <div className="masthead__text">
          <div className="factbook-hero-boxes">
            {bounds ? (
              <CountryMapTile bounds={bounds} countryName={countryName} mapboxAvailable={mapboxAvailable} />
            ) : (
              <GalleryTile label="Map" noun="map" count={mapImages.length} image={mapImages[0]} onOpen={() => setGallery("map")} />
            )}
            <GalleryTile label="Images" noun="photo" count={photos.length} image={photos[0]} onOpen={() => setGallery("photos")} />
          </div>

          <div className="masthead__facts">
            {government.value ? (
              <p className="masthead__form">
                <i className="class-mark" style={{ "--class-mark": classifyGovernment(governmentTypeLabel).color } as CSSProperties} />
                {government.value}
              </p>
            ) : null}
            {government.note ? <p className="masthead__note">{government.note}</p> : null}
            {officialNameForms.length > 0 ? (
              <p className="masthead__official">
                <CountryFlag iso2={iso2} size={20} decorative />
                <span>
                  <span className="masthead__label">Official name{officialNameForms.length > 1 ? "s" : ""}: </span>
                  {officialNameForms.map((form, i) => (
                    <span key={`${form.languageTag}-${form.value}`}>
                      {i > 0 ? ", " : null}
                      <SourceText languageTag={form.languageTag}>{form.value}</SourceText>
                    </span>
                  ))}
                </span>
              </p>
            ) : (
              <p className="masthead__official">
                <CountryFlag iso2={iso2} size={20} decorative />
              </p>
            )}
            <dl className="masthead__figures">
              <MastheadFact label="Population" value={popStr} source={populationResolver} />
              <MastheadFact label="GDP (PPP)" value={gdpStr} source={gdpResolver} />
              <div>
                <dt>Status</dt>
                <dd>
                  <JurisdictionStatusDisclosure status={jurisdictionStatus} placement="hero" />
                </dd>
              </div>
            </dl>
            {reconciliationNotice ? <p className="masthead__notice">{reconciliationNotice}</p> : null}
          </div>
        </div>
      </section>

      {nav}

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
