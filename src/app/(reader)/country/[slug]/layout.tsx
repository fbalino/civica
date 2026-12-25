import type { Metadata } from "next";
import { editionWords } from "@/lib/factbook/reconcile/reader-language";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
import { reconciliation } from "@/lib/content/site-state";
import {
  darkEngravingCaption,
  engravingCaption,
} from "@/lib/data/engraving-captions";
import {
  darkTerritoryEngravingCaption,
  territoryEngravingCaption,
} from "@/lib/data/territory-engraving-captions";
import { withOg } from "@/lib/og";
import { JsonLd } from "@/lib/seo/json-ld";
import {
  buildBreadcrumbList,
  buildJurisdiction,
  type JsonLdNode,
} from "@/lib/seo/jsonld";
import { FactbookHeaderStrip } from "@/components/factbook/FactbookHeaderStrip";
import { CivicaAIDrawer } from "@/components/factbook/CivicaAIDrawer";
import { CountryTabBar } from "@/components/country/CountryTabBar";
import type { LightboxImage } from "@/components/factbook/FactbookLightbox";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { db } from "@/lib/db";
import { getCurrentEntityNameForms } from "@/lib/i18n/name-form-store";
import { classifyGovernment } from "@/lib/data/government-category";
import { formatGovernmentType } from "@/lib/text/clean";
import { getCountryGallery, wikimediaUrl } from "@/lib/data/country-photos";
import { getCountryBounds } from "@/lib/data/country-bounds";
import {
  countryHeroPhoto,
  territoryHeroPhoto,
} from "@/lib/data/country-hero-photos";
import { fallbackWithoutDatabase, rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { Tag } from "@/components/editorial/Tag";
import "@/app/styles/routes/country.css";

function galleryCaption(p: { caption: string; license?: string }): string {
  const license =
    p.license && p.license !== "Wikimedia Commons" ? ` · ${p.license}` : "";
  return `${p.caption}${license} · Wikimedia Commons`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) return { title: "Country Not Found" };
  const status = jurisdiction.jurisdictionStatus;
  const title = `${jurisdiction.name} — Government & Political System`;
  // PUBLIC_CLAIM: country.source-layer
  const description = `${status.label}: how ${jurisdiction.name} is governed, with branches of power, geography, people, economy, and source-linked status context.`;
  const url = `https://civicaatlas.org/country/${slug}`;
  return {
    title,
    // withOg injects the shared default social image, because Next replaces
    // (not merges) the root layout's openGraph when a page sets its own. The
    // document `title` gets the "· Civica Atlas" template appended by Next; the
    // OG title is standalone, so we brand it explicitly and never double-suffix.
    description,
    alternates: { canonical: url },
    openGraph: withOg({
      title: `${title} · Civica Atlas`,
      description,
      url,
      type: "website",
    }),
  };
}

export default async function CountryLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}) {
  const { slug } = await params;

  // A DB/query failure must bubble to the error boundary (500, non-indexable),
  // NOT be swallowed into a 404 (indexable, would de-index a real country).
  // getJurisdictionBySlug returns null only for a genuinely absent slug. (PLT-026)
  const jurisdiction = await getJurisdictionBySlug(slug);
  if (!jurisdiction) notFound();

  // The masthead's three reconciled facts.
  const headerFacts = await getCanonicalFactsForJurisdiction(jurisdiction.id, [
    "population_total",
    "gdp_ppp_usd_billions",
    "vdem_row",
  ]).catch(
    // A failed read aborts the cached render (PLT-033).
    fallbackWithoutDatabase(
      () =>
        ({}) as Record<
          string,
          import("@/lib/factbook/reconcile/types").ResolverOutput
        >,
    ),
  );

  const regime = headerFacts["vdem_row"];

  const govLabel =
    formatGovernmentType(
      jurisdiction.governmentTypeDetail ?? jurisdiction.governmentType,
    ) ||
    classifyGovernment(
      jurisdiction.governmentTypeDetail ?? jurisdiction.governmentType,
    ).label;

  // Gallery: Wikimedia photos + map assets. Slug lookup covers media for
  // territory pages without changing reconciliation identity fields.
  const gallery = getCountryGallery({
    iso3: jurisdiction.iso3,
    slug: jurisdiction.slug,
  });
  // alt="" (decorative): the lightbox renders `caption` as a visible caption
  // immediately beside the enlarged image (FactbookLightbox.tsx), so a
  // matching `alt` would announce the same sentence twice (DESIGN.md
  // "Alternative text").
  const mapImages: LightboxImage[] = gallery
    ? gallery.mapImages.map((p) => ({
        src: wikimediaUrl(p.file, 1200),
        alt: "",
        caption: galleryCaption(p),
      }))
    : [];
  const photos: LightboxImage[] = gallery
    ? gallery.photos.map((p) => ({
        src: wikimediaUrl(p.file, 1200),
        alt: "",
        caption: galleryCaption(p),
      }))
    : [];

  // Bounding box + centroid for the masthead's live interactive map (falls back
  // to the static locator tile when a country has no bounds entry).
  const bounds = getCountryBounds(jurisdiction.iso3);
  const mapboxAvailable = Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  const engravingCode = jurisdiction.iso3
    ? jurisdiction.iso3.toLowerCase()
    : null;
  // Release art is WebP-only. Check checked-in caption/hero registries instead
  // of runtime fs.existsSync over public/ so static art is never traced into
  // serverless function bundles.
  const iso3Caption = engravingCode ? engravingCaption(engravingCode) : null;
  const iso3EngravingSrc = iso3Caption
    ? `/engravings/countries/${engravingCode}.webp`
    : null;
  const territoryCaption = territoryEngravingCaption(slug);
  const territoryEngravingSrc = territoryCaption
    ? `/engravings/territories/${slug}.webp`
    : null;
  const countryEngravingSrc = iso3EngravingSrc ?? territoryEngravingSrc;
  const iso3EngravingDarkSrc = iso3EngravingSrc
    ? `/engravings/countries/${engravingCode}-dark.webp`
    : null;
  const territoryEngravingDarkSrc = territoryEngravingSrc
    ? `/engravings/territories/${slug}-dark.webp`
    : null;
  const countryEngravingDarkSrc = iso3EngravingSrc
    ? iso3EngravingDarkSrc
    : territoryEngravingSrc
      ? territoryEngravingDarkSrc
      : null;
  const photoHero =
    countryHeroPhoto(jurisdiction.iso3) ?? territoryHeroPhoto(slug);
  const countryHeroSrc = photoHero?.lightSrc ?? countryEngravingSrc;
  const countryHeroDarkSrc = photoHero?.darkSrc ?? countryEngravingDarkSrc;
  const heroCaption =
    photoHero?.lightCaption ??
    (iso3EngravingSrc ? iso3Caption : territoryCaption);
  const heroDarkCaption =
    photoHero?.darkCaption ??
    (iso3EngravingDarkSrc
      ? (darkEngravingCaption(jurisdiction.iso3) ?? heroCaption)
      : territoryEngravingDarkSrc
        ? (darkTerritoryEngravingCaption(slug) ?? heroCaption)
        : null);

  // Structured data: Home → Countries & areas → {Name} breadcrumb, plus a
  // Country node only for the closed sovereign-state class and a neutral Place
  // for other sourced jurisdiction types. No extra DB query is required.
  // EXP-029: stored, source-backed official name forms for the masthead.
  // Absent forms stay absent — never derived from the English display name.
  let officialNameForms: { value: string; languageTag: string }[] = [];
  try {
    const storedForms = await getCurrentEntityNameForms(
      db,
      "jurisdiction",
      jurisdiction.id,
    );
    officialNameForms = storedForms
      .filter((form) => form.nameRole === "official")
      .map((form) => ({ value: form.value, languageTag: form.languageTag }));
  } catch (error) {
    // A failed read aborts the cached render (PLT-033). Without a configured
    // database the masthead renders without source forms; nothing is implied.
    rethrowDatabaseFailure(error);
  }

  const countryPath = `/country/${slug}`;
  const seoNodes: JsonLdNode[] = [
    buildBreadcrumbList([
      { name: "Home", url: "/" },
      { name: "Countries & areas", url: "/country" },
      { name: jurisdiction.name },
    ]),
  ];
  const countryNode = buildJurisdiction({
    name: jurisdiction.name,
    path: countryPath,
    wikidataQid: jurisdiction.wikidataQid,
    sovereignState: jurisdiction.type === "sovereign_state",
    statusLabel: jurisdiction.jurisdictionStatus.label,
    statusNote: jurisdiction.jurisdictionStatus.note,
  });
  if (countryNode) seoNodes.push(countryNode);

  return (
    <>
      <JsonLd data={seoNodes} />
      <FactbookHeaderStrip
        slug={slug}
        countryName={jurisdiction.name}
        officialNameForms={officialNameForms}
        iso2={jurisdiction.iso2}
        iso3={jurisdiction.iso3}
        regime={regime?.canonical?.factValue ? { value: regime.canonical.factValue, source: factSourceRefOf(regime, "vdem_row"), edition: editionWords(regime.canonical.upstreamVintageLabel)?.split(",")[0] ?? null } : null}
        governmentTypeLabel={govLabel}
        jurisdictionStatus={jurisdiction.jurisdictionStatus}
        population={jurisdiction.population}
        gdp={
          jurisdiction.gdpBillions
            ? jurisdiction.gdpBillions * 1_000_000_000
            : null
        }
        populationResolver={
          headerFacts["population_total"]
            ? factSourceRefOf(headerFacts["population_total"], "population_total")
            : null
        }
        gdpResolver={
          headerFacts["gdp_ppp_usd_billions"]
            ? factSourceRefOf(
                headerFacts["gdp_ppp_usd_billions"],
                "gdp_ppp_usd_billions",
              )
            : null
        }
        mapImages={mapImages}
        photos={photos}
        bounds={bounds}
        mapboxAvailable={mapboxAvailable}
        engravingSrc={countryHeroSrc}
        engravingDarkSrc={countryHeroDarkSrc}
        heroArtKind={photoHero ? (photoHero.kind ?? "watercolor") : "engraving"}
        heroCaption={heroCaption}
        heroDarkCaption={heroDarkCaption}
        reconciliationNotice={
          (headerFacts["population_total"]?.canonical &&
            headerFacts["population_total"].canonical.sourceId !==
              "cia_factbook") ||
          (headerFacts["gdp_ppp_usd_billions"]?.canonical &&
            headerFacts["gdp_ppp_usd_billions"].canonical.sourceId !==
              "cia_factbook") ? (
            <>
              Some figures reconciled across multiple sources via Civica&apos;s
              methodology{" "}
              <span className="nowrap">
                ({reconciliation.version.replace(/-beta$/, "")}
                {reconciliation.status === "beta" ? (
                  <>
                    {" "}
                    <Tag >Beta</Tag>
                  </>
                ) : null}
                ).
              </span>{" "}
              <Link
                href="/country/methodology/reconciliation"
               
              >
                Methodology
              </Link>
            </>
          ) : null
        }
        nav={<CountryTabBar slug={slug} />}
      />

      {/* The "jump to another country" search + its sticky-bar handoff now
       *  live INSIDE each tab via <CountryJumpSearch> (a normal-flow field at
       *  the top of the tab content + a sentinel + the shared sticky bar). The
       *  layout no longer owns the sentinel or the sticky bar, so the reveal
       *  is driven by the in-content field's own position — identical on every
       *  tab, and guaranteed one-at-a-time. Each tab fetches its own country
       *  list and renders the component. */}
      {children}

      <CivicaAIDrawer
        countryName={jurisdiction.name}
        threadKey={`country:${slug}`}
        suggestions={[
          `How does ${jurisdiction.name}'s government work?`,
          "Recent Pulse events",
          "When's the next election?",
        ]}
      />
    </>
  );
}
