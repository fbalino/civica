import { formatGovernmentType } from "@/lib/text/clean";
import Link from "next/link";
import {
  countReferenceJurisdictions,
  getJurisdictionsBySlugs,
} from "@/lib/db/queries-jurisdictions";
import {
  readFreshCachedFieldFromRow,
  getCanonicalFactsForJurisdictions,
} from "@/lib/factbook/reconcile/api";
import { CountrySearchCombobox } from "@/components/CountrySearchCombobox";
import { PageHeader } from "@/components/PageHeader";
import { CountryCard, type CountryCardStat } from "@/components/home/CountryCard";
import { Banner } from "@/components/editorial/Banner";
import { ThemedDecorativeImage } from "@/components/ThemedDecorativeImage";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";

function SpotEngraving({
  src,
  darkSrc,
}: {
  src: string;
  darkSrc: string;
}) {
  return (
    <ThemedDecorativeImage src={src} darkSrc={darkSrc} />
  );
}

type FeaturedCountryRow = Awaited<
  ReturnType<typeof getJurisdictionsBySlugs>
>[number];

/** Human-readable population (e.g. "123.3M", "1.41B"). Null-safe. */
function formatPopulation(pop: number | string | null): string | null {
  const n = typeof pop === "string" ? Number(pop) : pop;
  if (n == null || !Number.isFinite(n) || n <= 0) return null;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return String(Math.round(n));
}

/** The CIA World Factbook's type, never the reconstructed regime class: see GovernmentTaxonomyBlock. */
function govLabel(row: FeaturedCountryRow): string | null {
  return formatGovernmentType(row.governmentType) || null;
}

/** Build the (real-data-only) stat columns for a featured CountryCard. */
function buildCardStats(
  row: FeaturedCountryRow,
  cacheReadAt: Date,
): CountryCardStat[] {
  const stats: CountryCardStat[] = [];
  const gov = govLabel(row);
  if (gov) stats.push({ label: "Government type", value: gov });
  const pop = formatPopulation(
    readFreshCachedFieldFromRow(row, "population_total", {
      now: cacheReadAt,
    }).value,
  );
  if (pop) stats.push({ label: "Population", value: pop });
  return stats;
}

export async function HomeGrid() {
  const cacheReadAt = new Date();
  let catalogCount: number | null = null;
  let featured: FeaturedCountryRow[] = [];
  let catalogAvailable = true;
  try {
    [catalogCount, featured] = await Promise.all([
      countReferenceJurisdictions(),
      getJurisdictionsBySlugs(["japan", "estonia"]),
    ]);
  } catch (error) {
    // A failed read aborts the cached render (PLT-033).
    rethrowDatabaseFailure(error);
    catalogAvailable = false;
  }

  // Featured cards use the atlas jurisdiction spine, never a derived ranking.
  const japan = featured.find((row) => row.slug === "japan") ?? null;
  const estonia = featured.find((row) => row.slug === "estonia") ?? null;

  // Resolve income-group chips for the featured cards (canonical fact layer).
  const featuredIds = featured.map((row) => row.id);
  const incomeByJur: Record<string, string | null> = {};
  if (featuredIds.length > 0) {
    try {
      const resolved = await getCanonicalFactsForJurisdictions(featuredIds, [
        "world_bank_income_group",
      ]);
      for (const id of featuredIds) {
        incomeByJur[id] =
          resolved[id]?.["world_bank_income_group"]?.canonical?.factValue ?? null;
      }
    } catch (error) {
      // A failed read aborts the cached render (PLT-033).
      rethrowDatabaseFailure(error);
    }
  }

  return (
    <div className="home">
      <PageHeader
        display
        titleId="home-title"
        title="How every country is governed"
        /* PUBLIC_CLAIM: home.visible-positioning */
        description={
          <>
            Civica Atlas is a provenance-first comparative reference to how
            every country is governed. Independent and nonpartisan, it is built
            on source-native evidence.
            {/* PROVENANCE_COVERAGE: home.catalog-count */}
            {catalogCount ? ` It covers ${catalogCount} countries and territories.` : null}
          </>
        }
      >
        <CountrySearchCombobox placeholder="Find a country" ariaLabel="Search countries and areas" />
        {!catalogAvailable ? (
          <Banner variant="warn">
            The country catalog is temporarily unavailable. Civica is not
            treating this as a zero-country atlas.
          </Banner>
        ) : null}
      </PageHeader>

      {/* Factbook */}
      <section className="home-feature">
        <div className="home-feature-main">
          <h2 className="home-feature-title">
            Start with a country. See its institutions, leaders, and source-linked facts
          </h2>
          <p className="home-feature-desc">
            Each profile brings together government structure, current leaders,
            legislature, economy, and society. Open the profile for source details
            and known gaps; the summary cards do not show provenance for every value.
          </p>
          <Link href="/country" className="btn btn--text">
            <span>Explore Countries</span>
          </Link>
        </div>
        <div className="home-feature-visual-slot">
          {japan ? (
            <CountryCard
              name={japan.name}
              iso2={japan.iso2}
              incomeGroup={incomeByJur[japan.id] ?? null}
              stats={buildCardStats(japan, cacheReadAt)}
              iso3="jpn"
              href={`/country/${japan.slug}`}
            />
          ) : (
            <div className="home-feature-visual">
              <div className="home-engraving">
                <SpotEngraving
                  src="/engravings/spot-column.webp"
                  darkSrc="/engravings/spot-column-dark.webp"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Atlas */}
      <section className="home-feature">
        <div className="home-feature-main">
          <h2 className="home-feature-title">
            Compare political systems and institutions on one map
          </h2>
          <p className="home-feature-desc">
            Browse legislatures, chambers, government systems, and other institutions
            across countries.
          </p>
          <Link href="/atlas" className="btn btn--text">
            <span>Explore Atlas</span>
          </Link>
        </div>
        <div className="home-feature-visual-slot">
          {estonia ? (
            <CountryCard
              name={estonia.name}
              iso2={estonia.iso2}
              incomeGroup={incomeByJur[estonia.id] ?? null}
              stats={buildCardStats(estonia, cacheReadAt)}
              iso3="est"
              href={`/country/${estonia.slug}`}
            />
          ) : (
            <div className="home-feature-visual">
              <div className="home-engraving">
                <SpotEngraving
                  src="/engravings/spot-globe.webp"
                  darkSrc="/engravings/spot-globe-dark.webp"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Governance Evidence */}
      <section className="home-feature">
        <div className="home-feature-main">
          <h2 className="home-feature-title">Compare what established sources report</h2>
          {/* PUBLIC_CLAIM: home.secondary-research */}
          <p className="home-feature-desc">
            The dashboard presents governance observations on their original
            scales, with source, vintage, and rights context. It does not average
            them into a Civica country ranking.
          </p>
          <Link href="/governance-evidence" className="btn btn--text">
            <span>Explore Governance Evidence</span>
          </Link>
        </div>
        <div className="home-feature-visual-slot">
          {/* PROVENANCE_COVERAGE: home.evidence-teaser */}
          <div className="home-feature-visual">
            <div className="home-engraving home-engraving--landscape">
              <SpotEngraving
                src="/hero-art/pages/home-governance-evidence.webp"
                darkSrc="/hero-art/pages/home-governance-evidence-dark.webp"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
