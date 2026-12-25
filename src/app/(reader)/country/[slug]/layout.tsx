import type { Metadata } from "next";
import { regimeYear } from "@/lib/atlas/layer-edition";
import { factSourceRefOf } from "@/lib/factbook/reconcile/fact-panel-model";
import { shownBasis } from "@/lib/factbook/reconcile/source-comparison";
import { notFound } from "next/navigation";
import { getJurisdictionBySlug } from "@/lib/db/queries-jurisdictions";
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
import { AskCivica } from "@/components/ask-civica/AskCivica";
import { locatorOf } from "@/components/charts/world/locator";
import { LocatorMap } from "@/components/charts/world/LocatorMap";
import { getCanonicalFactsForJurisdiction } from "@/lib/factbook/reconcile/api";
import { factFormat } from "@/lib/factbook/reconcile/fact-format";
import { getFactbookSections } from "@/lib/db/queries-factbook";
import { readGovernment } from "@/lib/country/powers";
import { systemInWords } from "@/lib/country/sentence";
import { governmentInWords } from "@/lib/text/clean";
import {
  countryHeroPhoto,
  territoryHeroPhoto,
} from "@/lib/data/country-hero-photos";
import { fallbackWithoutDatabase } from "@/lib/platform/cached-render";
import { OpenAtTheName } from "./OpenAtTheName";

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

  // The masthead's reconciled facts.
  const headerFacts = await getCanonicalFactsForJurisdiction(jurisdiction.id, [
    "population_total",
    "gdp_ppp_usd_billions",
    "vdem_row",
    "area_total_km2",
    "life_expectancy_years",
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
  // A class is years old by the time it is read, so its year stands beside it.
  const classYear = regime?.canonical ? regimeYear(regime.canonical) : null;

  /** One of them as the page prints it. A total of zero is a rounded one. */
  const shownFact = (key: "area_total_km2" | "life_expectancy_years") => {
    const output = headerFacts[key];
    const number = output?.canonical?.factValueNumeric;
    return output && number ? { value: factFormat(key).value(number), source: factSourceRefOf(output, key) } : null;
  };

  // The Factbook tab reads the same sections, once for both.
  const sections = await getFactbookSections(jurisdiction.id).catch(fallbackWithoutDatabase(() => []));
  const system = systemInWords(readGovernment(sections.find(({ sectionName }) => sectionName === "government")?.sectionData));

  const govLabel = governmentInWords(jurisdiction.governmentTypeDetail ?? jurisdiction.governmentType);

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
        locator={jurisdiction.iso3 && locatorOf(jurisdiction.iso3) ? <LocatorMap iso3={jurisdiction.iso3} name={jurisdiction.name} /> : null}
        regime={regime?.canonical?.factValue ? { value: regime.canonical.factValue, source: factSourceRefOf(regime, "vdem_row"), edition: classYear === null ? "year not on record" : `for ${classYear}` } : null}
        governmentTypeLabel={govLabel}
        system={system}
        area={shownFact("area_total_km2")}
        lifeExpectancy={shownFact("life_expectancy_years")}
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
        gdpBasis={headerFacts["gdp_ppp_usd_billions"] ? shownBasis(headerFacts["gdp_ppp_usd_billions"], "gdp_ppp_usd_billions") : null}
        engravingSrc={countryHeroSrc}
        engravingDarkSrc={countryHeroDarkSrc}
        heroArtKind={photoHero ? (photoHero.kind ?? "watercolor") : "engraving"}
        heroCaption={heroCaption}
        heroDarkCaption={heroDarkCaption}
      />

      {children}

      <OpenAtTheName />
      <AskCivica slug={slug} name={jurisdiction.name} />
    </>
  );
}
