"use client";

import React, { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MetricStripPlot } from "@/components/outcomes/MetricStripPlot";
import { Tooltip } from "@/components/editorial/Tooltip";
import { Disclosure } from "@/components/editorial/Disclosure";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Checkbox, Select } from "@/components/editorial/Field";
import { MultiSelect } from "@/components/editorial/MultiSelect";
import { SegmentedControl } from "@/components/editorial/SegmentedControl";
import { Sheet } from "@/components/editorial/Sheet";
import { Skeleton } from "@/components/editorial/Skeleton";
import type { GovernmentTaxonomyLens } from "@/lib/government-taxonomy";
import type {
  StripDot,
  GovTypeBand,
  MetricDef,
} from "@/components/outcomes/MetricStripPlot";
import { Breadcrumbs } from "@/components/editorial/Breadcrumbs";
import { formatPublicNumber } from "@/lib/i18n/presentation";
import { Button } from "@/components/editorial/Button";

// ─── Prop types ───────────────────────────────────────────────────────────────

export interface MetricOption {
  id: string;
  name: string;
  description: string | null;
  category: string;
  unit: string | null;
  higherIsBetter: boolean;
  coverageCount?: number;
  latestYear?: number;
}

interface OutcomesExplorerProps {
  metrics: MetricOption[];
  initialMetricId: string;
  initialYear: number;
  /** "civica-conditions" = new Conditions framing; default = legacy Outcomes framing */
  pageVariant?: "civica-conditions" | "outcomes";
}

// ─── Strip data response ──────────────────────────────────────────────────────

interface StripDataResponse {
  data: StripDot[];
  govTypeBands: Record<string, GovTypeBand>;
  metricDef: MetricDef;
  coverage: { total: number; withData: number };
  taxonomy?: GovernmentTaxonomyLens;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const CONTINENTS = ["Africa", "Americas", "Asia", "Europe", "Oceania"] as const;
const CURRENT_YEAR = new Date().getFullYear();
const MIN_YEAR = 2000;

function buildYearOptions(latestYear?: number) {
  const top = Math.max(latestYear ?? CURRENT_YEAR, CURRENT_YEAR);
  const years: number[] = [];
  for (let y = top; y >= MIN_YEAR; y--) years.push(y);
  return years;
}

// Group metrics by category
function groupByCategory(metrics: MetricOption[]) {
  const map = new Map<string, MetricOption[]>();
  for (const m of metrics) {
    if (!map.has(m.category)) map.set(m.category, []);
    map.get(m.category)!.push(m);
  }
  return map;
}

function TaxonomyGlossaryCard({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  return (
    <Tooltip content={title} triggerStyle={{ display: "block" }}>
      <div
        style={{
          borderLeft: "1px solid var(--rule-hair)",
          paddingLeft: "var(--s-3)",
        }}
      >
        <div
          style={{
            fontWeight: "var(--weight-label)" as React.CSSProperties["fontWeight"],
            fontSize: "var(--text-12)",
            color: "var(--ink-1)",
            marginBottom: "var(--s-1)",
          }}
        >
          {label}
        </div>
        <p
          style={{
            margin: 0,
            fontSize: "var(--text-14)",
            color: "var(--ink-2)",
            lineHeight: "var(--lead-text)",
          }}
        >
          {description}
        </p>
      </div>
    </Tooltip>
  );
}

// ─── Country detail panel ─────────────────────────────────────────────────────

interface CountryDetail {
  countryName: string;
  govType: string;
  value: number;
  rank: number | null;
  totalRanked: number | null;
  slug: string;
  unit?: string | null;
  metricName: string;
}

function DetailPanel({ detail, onClose, isDesktop }: { detail: CountryDetail; onClose: () => void; isDesktop: boolean }) {
  const value = formatPublicNumber(detail.value, { maximumFractionDigits: Math.abs(detail.value) >= 1000 ? 1 : 2 });
  return (
    <Sheet label={detail.countryName} open onClose={onClose} side={isDesktop ? "end" : "bottom"}>
      <DefinitionRows
        rows={[
          { term: detail.metricName, value: detail.unit ? `${value} ${detail.unit}` : value },
          { term: "Government", value: detail.govType },
          ...(detail.rank != null && detail.totalRanked != null ? [{ term: "Rank", value: `${detail.rank} of ${detail.totalRanked}` }] : []),
        ]}
      />
      <Button href={`/country/${detail.slug}`} arrow>
        Open country page
      </Button>
    </Sheet>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function OutcomesExplorer({
  metrics,
  initialMetricId,
  initialYear,
  pageVariant = "outcomes",
}: OutcomesExplorerProps) {
  const isConditionsPage = pageVariant === "civica-conditions";
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  // ── State ──
  const [metricId, setMetricId] = useState<string>(() => {
    return searchParams.get("metric") ?? initialMetricId;
  });
  const [year, setYear] = useState<number>(() => {
    const y = searchParams.get("year");
    return y ? parseInt(y, 10) : initialYear;
  });
  const [selectedGovTypes, setSelectedGovTypes] = useState<string[]>(() => {
    const raw = searchParams.get("govTypes");
    return raw ? raw.split(",").filter(Boolean) : [];
  });
  const [taxonomy, setTaxonomy] = useState<GovernmentTaxonomyLens>(() => {
    const raw = searchParams.get("taxonomy");
    return raw === "raw" || raw === "regime" ? raw : "structural";
  });
  const [selectedRegions, setSelectedRegions] = useState<string[]>(() => {
    const raw = searchParams.get("regions");
    return raw ? raw.split(",").filter(Boolean) : [];
  });
  const [smallMultiples, setSmallMultiples] = useState(false);

  // ── Fetched data ──
  const [stripData, setStripData] = useState<StripDataResponse | null>(null);
  const [allStripData, setAllStripData] = useState<
    Record<string, StripDataResponse>
  >({});
  const [loading, setLoading] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);

  // ── Selected country detail ──
  const [selectedCountry, setSelectedCountry] = useState<CountryDetail | null>(
    null
  );

  // ── Responsive ──
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // ── Current metric object ──
  const currentMetric = useMemo(
    () => metrics.find((m) => m.id === metricId) ?? metrics[0],
    [metrics, metricId]
  );

  const resolvedMetricDef = useMemo<MetricDef | null>(() => {
    if (stripData?.metricDef) return stripData.metricDef;
    if (!currentMetric) return null;
    return {
      id: currentMetric.id,
      name: currentMetric.name,
      description: currentMetric.description,
      category: currentMetric.category,
      unit: currentMetric.unit,
      higherIsBetter: currentMetric.higherIsBetter,
      sourceName: currentMetric.name,
    };
  }, [currentMetric, stripData]);

  // ── Year options for selected metric ──
  const yearOptions = useMemo(
    () => buildYearOptions(currentMetric?.latestYear),
    [currentMetric]
  );

  // ── Unique gov types from current strip data ──
  const availableGovTypes = useMemo(() => {
    if (!stripData) return [];
    const seen = new Set<string>();
    for (const d of stripData.data) {
      if (d.govType) seen.add(d.govType);
    }
    return Array.from(seen).sort();
  }, [stripData]);

  // ── URL sync ──
  const syncUrl = useCallback(
    (
      newMetric: string,
      newYear: number,
      newGovTypes: string[],
      newTaxonomy: GovernmentTaxonomyLens,
      newRegions: string[],
    ) => {
      const params = new URLSearchParams();
      params.set("metric", newMetric);
      params.set("year", String(newYear));
      if (newTaxonomy !== "structural") {
        params.set("taxonomy", newTaxonomy);
      }
      if (newGovTypes.length > 0) {
        params.set("govTypes", newGovTypes.join(","));
      }
      if (newRegions.length > 0) {
        params.set("regions", newRegions.join(","));
      }
      // `/outcomes` was removed (it now 308-redirects to /civica-conditions),
      // so this page always lives at /civica-conditions.
      const basePath = "/civica-conditions";
      startTransition(() => {
        router.replace(`${basePath}?${params.toString()}`, { scroll: false });
      });
    },
    [router]
  );

  // ── Fetch single metric strip data ──
  const fetchStripData = useCallback(
    async (
      mId: string,
      yr: number,
      govTypes: string[],
      nextTaxonomy: GovernmentTaxonomyLens,
      regions: string[],
    ) => {
      setLoading(true);
      try {
        const govTypesParam =
          govTypes.length > 0
            ? `&govTypes=${encodeURIComponent(govTypes.join(","))}`
            : "";
        const taxonomyParam =
          nextTaxonomy !== "raw" ? `&taxonomy=${encodeURIComponent(nextTaxonomy)}` : "";
        const regionsParam =
          regions.length > 0
            ? `&regions=${encodeURIComponent(regions.join(","))}`
            : "";
        const res = await fetch(
          `/api/metrics/${mId}/strip-data?year=${yr}${govTypesParam}${taxonomyParam}${regionsParam}`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: StripDataResponse = await res.json();
        setStripData(json);
      } catch (err) {
        console.error("Failed to fetch strip data:", err);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // ── Fetch all metrics strip data (small multiples) ──
  const fetchAllStripData = useCallback(
    async (
      yr: number,
      govTypes: string[],
      nextTaxonomy: GovernmentTaxonomyLens,
      regions: string[],
    ) => {
      setLoadingAll(true);
      try {
        const govTypesParam =
          govTypes.length > 0
            ? `&govTypes=${encodeURIComponent(govTypes.join(","))}`
            : "";
        const taxonomyParam =
          nextTaxonomy !== "raw" ? `&taxonomy=${encodeURIComponent(nextTaxonomy)}` : "";
        const regionsParam =
          regions.length > 0
            ? `&regions=${encodeURIComponent(regions.join(","))}`
            : "";
        const results = await Promise.allSettled(
          metrics.map((m) =>
            fetch(
              `/api/metrics/${m.id}/strip-data?year=${yr}${govTypesParam}${taxonomyParam}${regionsParam}`
            ).then((r) => r.json() as Promise<StripDataResponse>)
          )
        );
        const map: Record<string, StripDataResponse> = {};
        results.forEach((r, i) => {
          if (r.status === "fulfilled") {
            map[metrics[i].id] = r.value;
          }
        });
        setAllStripData(map);
      } catch (err) {
        console.error("Failed to fetch all strip data:", err);
      } finally {
        setLoadingAll(false);
      }
    },
    [metrics]
  );

  // ── Effects ──

  // Fetch on metric/year/govTypes change
  useEffect(() => {
    fetchStripData(metricId, year, selectedGovTypes, taxonomy, selectedRegions);
  }, [metricId, year, selectedGovTypes, taxonomy, selectedRegions, fetchStripData]);

  // Fetch all when small multiples enabled
  useEffect(() => {
    if (smallMultiples) {
      fetchAllStripData(year, selectedGovTypes, taxonomy, selectedRegions);
    }
  }, [
    smallMultiples,
    year,
    selectedGovTypes,
    taxonomy,
    selectedRegions,
    fetchAllStripData,
  ]);

  // ── Handlers ──

  const handleMetricChange = (id: string) => {
    setMetricId(id);
    const newMetric = metrics.find((m) => m.id === id);
    const newYear = newMetric?.latestYear ?? year;
    setYear(newYear);
    setSelectedGovTypes([]);
    setSelectedCountry(null);
    syncUrl(id, newYear, [], taxonomy, selectedRegions);
  };

  const handleYearChange = (yr: number) => {
    setYear(yr);
    setSelectedCountry(null);
    syncUrl(metricId, yr, selectedGovTypes, taxonomy, selectedRegions);
  };

  const handleGovTypeToggle = (govType: string) => {
    let next: string[];
    if (govType === "__all__") {
      next = [];
    } else {
      const already = selectedGovTypes.includes(govType);
      if (already) {
        next = selectedGovTypes.filter((g) => g !== govType);
      } else {
        next = [...selectedGovTypes, govType];
      }
    }
    setSelectedGovTypes(next);
    syncUrl(metricId, year, next, taxonomy, selectedRegions);
  };

  const handleTaxonomyChange = (nextTaxonomy: GovernmentTaxonomyLens) => {
    setTaxonomy(nextTaxonomy);
    setSelectedGovTypes([]);
    setSelectedCountry(null);
    syncUrl(metricId, year, [], nextTaxonomy, selectedRegions);
  };

  const handleRegionToggle = (region: string) => {
    setSelectedRegions((prev) => {
      const next = prev.includes(region)
        ? prev.filter((r) => r !== region)
        : [...prev, region];
      syncUrl(metricId, year, selectedGovTypes, taxonomy, next);
      return next;
    });
  };

  const clearGovTypes = () => {
    setSelectedGovTypes([]);
    syncUrl(metricId, year, [], taxonomy, selectedRegions);
  };

  const clearRegions = () => {
    setSelectedRegions([]);
    syncUrl(metricId, year, selectedGovTypes, taxonomy, []);
  };

  const handleCountryClick = (slug: string) => {
    if (!stripData) return;
    const dot = stripData.data.find((d) => d.slug === slug);
    if (!dot) return;
    setSelectedCountry({
      countryName: dot.countryName,
      govType: dot.govType,
      value: dot.value,
      rank: dot.rank,
      totalRanked: dot.totalRanked,
      slug,
      unit: stripData.metricDef.unit,
      metricName: stripData.metricDef.name,
    });
  };

  const handleCountryClickInMultiple = (
    mId: string,
    slug: string
  ) => {
    const data = allStripData[mId];
    if (!data) return;
    const dot = data.data.find((d) => d.slug === slug);
    if (!dot) return;
    setSelectedCountry({
      countryName: dot.countryName,
      govType: dot.govType,
      value: dot.value,
      rank: dot.rank,
      totalRanked: dot.totalRanked,
      slug,
      unit: data.metricDef.unit,
      metricName: data.metricDef.name,
    });
  };

  // ── Category groups ──
  const categoryGroups = useMemo(() => groupByCategory(metrics), [metrics]);

  // Flattened, category-ordered metric options for the custom single-select
  // menu (the native <select> used <optgroup>; the popover keeps the same
  // category order and prefixes each label with its category for context).
  const metricMenuItems = useMemo(
    () =>
      Array.from(categoryGroups.entries()).flatMap(([cat, catMetrics]) =>
        catMetrics.map((m) => ({
          value: m.id,
          label: `${cat} · ${m.name}`,
        })),
      ),
    [categoryGroups],
  );

  const yearMenuItems = useMemo(
    () => yearOptions.map((y) => ({ value: String(y), label: String(y) })),
    [yearOptions],
  );

  const lensMenuItems = useMemo(
    () => [
      { value: "structural", label: "Structural form" },
      { value: "regime", label: "Regime type" },
      { value: "raw", label: "Raw source" },
    ],
    [],
  );

  // ── Metric selector ──
  const isMobile = !isDesktop;
  const useSegmented = !isMobile && metrics.length <= 6;

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
      `}</style>

      <section className="editorial-tool-page">
        <Breadcrumbs
          items={[
            { label: "Compare", href: "/compare" },
            { label: isConditionsPage ? "Civica Conditions" : "Outcomes" },
          ]}
        />

        {/* Page heading — compact tool header (not the tall hero) */}
        <h1 className="editorial-tool-title">
          {isConditionsPage
            ? "Civica Conditions: how do material conditions vary across countries?"
            : "How government type relates to country outcomes"}
        </h1>

        {/* Dek */}
        <p className="editorial-tool-dek">
          {isConditionsPage
            ? "Material conditions — human development, peace & security, and economic stability — are separate from governance. These charts show how conditions vary across countries and government types. Government type is one filter among many: history, geography, and external factors all matter."
            : "These charts show how country outcomes vary across government types. Differences here reflect history, geography, wealth, and dozens of other factors — not just institutional design. Read these as patterns to investigate, not conclusions."}
        </p>

        <div
          style={{
            maxWidth: 760,
            border: "1px solid var(--rule-hair)",
            background: "var(--surface-raised)",
            padding: "var(--s-3) var(--s-4)",
            marginBottom: "var(--s-6)",
          }}
        >
          <div
            style={{
              fontWeight: "var(--weight-label)" as React.CSSProperties["fontWeight"],
              fontSize: "var(--text-12)",
              color: "var(--ink-3)",
              marginBottom: "var(--s-2)",
            }}
          >
            Two taxonomy lenses
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0, 1fr))",
              gap: "var(--s-3)",
            }}
          >
            <TaxonomyGlossaryCard
              label="Structural form"
              title="Structural form: constitutional design, such as parliamentary republic, constitutional monarchy, or directorial republic."
              description="What the system is in constitutional terms."
            />
            <TaxonomyGlossaryCard
              label="Regime type"
              title="Regime type: executive-legislative accountability in the Bjornskov-Rode / CGV tradition."
              description="How executive accountability works."
            />
            <TaxonomyGlossaryCard
              label="Raw source"
              title="Raw source: the original CIA Factbook government-type wording kept for provenance."
              description="The original source label, preserved verbatim."
            />
          </div>
          <p
            style={{
              margin: "var(--s-3) 0 0",
              fontSize: "var(--text-14)",
              color: "var(--ink-2)",
              lineHeight: "var(--lead-text)",
            }}
          >
            These labels are metadata only. They do not change CI weights or
            outcome values.
          </p>
        </div>

        {/* ── Controls ── */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--s-3)",
            alignItems: "flex-start",
            marginBottom: "var(--s-6)",
          }}
        >
          {useSegmented ? (
            <div>
              <div
                style={{
                  fontWeight: "var(--weight-label)" as React.CSSProperties["fontWeight"],
                  fontSize: "var(--text-12)",
                  color: "var(--ink-3)",
                  marginBottom: "var(--s-1)",
                }}
              >
                Metric
              </div>
              <SegmentedControl ariaLabel="Metric" value={metricId} options={metrics.map((m) => ({ value: m.id, label: m.name }))} onChange={handleMetricChange} />
            </div>
          ) : (
            <Select label="Metric" value={metricId} options={metricMenuItems} onValueChange={handleMetricChange} />
          )}

          <Select label="Year" value={String(year)} options={yearMenuItems} onValueChange={(value) => handleYearChange(parseInt(value, 10))} />

          <Select label="Lens" value={taxonomy} options={lensMenuItems} onValueChange={(value) => handleTaxonomyChange(value as GovernmentTaxonomyLens)} />

          {availableGovTypes.length > 0 && (
            <MultiSelect label="Government type" options={availableGovTypes.map((value) => ({ value, label: value }))} selected={new Set(selectedGovTypes)} onToggle={handleGovTypeToggle} onClear={clearGovTypes} />
          )}

          <MultiSelect label="Region" options={CONTINENTS.map((value) => ({ value, label: value }))} selected={new Set(selectedRegions)} onToggle={handleRegionToggle} onClear={clearRegions} />

          <Checkbox label="All metrics" checked={smallMultiples} onChange={(event) => setSmallMultiples(event.target.checked)} />
        </div>

        {/* ── Chart area ── */}
        <div
          style={{
            position: "relative",
            marginRight: selectedCountry && isDesktop ? 340 : 0,
            transition: "margin-right 200ms ease",
          }}
        >
          {smallMultiples ? (
            loadingAll ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isDesktop
                    ? "repeat(2, 1fr)"
                    : "1fr",
                  gap: "var(--s-8)",
                }}
              >
                {metrics.map((m) => (
                  <Skeleton key={m.id} />
                ))}
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isDesktop
                    ? "repeat(2, 1fr)"
                    : "1fr",
                  gap: "var(--s-8)",
                }}
              >
                {metrics.map((m) => {
                  const sd = allStripData[m.id];
                  if (!sd) return null;
                  return (
                    <div key={m.id}>
                      <div
                        style={{
                          fontSize: "var(--text-13)",
                          fontWeight: "var(--weight-head)",
                          color: "var(--ink-2)",
                          marginBottom: "var(--s-2)",
                        }}
                      >
                        {m.name}
                      </div>
                      <div
                        style={{
                          transformOrigin: "top left",
                          transform: "scale(0.6)",
                          width: "calc(100% / 0.6)",
                          height: 0,
                          paddingBottom: "calc(100% / 0.6 * 0.5)",
                          position: "relative",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            position: "absolute",
                            inset: 0,
                          }}
                        >
                          <MetricStripPlot
                            data={sd.data}
                            govTypeBands={sd.govTypeBands}
                            metricDef={sd.metricDef}
                            year={year}
                            onCountryClick={(slug) =>
                              handleCountryClickInMultiple(m.id, slug)
                            }
                            coverage={sd.coverage}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : loading || !stripData ? (
            <Skeleton lines={5} />
          ) : stripData && resolvedMetricDef ? (
            <MetricStripPlot
              data={stripData.data}
              govTypeBands={stripData.govTypeBands}
              metricDef={resolvedMetricDef}
              year={year}
              onCountryClick={handleCountryClick}
              coverage={stripData.coverage}
            />
          ) : (
            <Skeleton lines={5} />
          )}
        </div>

        {/* ── Caption + source ── */}
        {!smallMultiples && stripData && resolvedMetricDef && (
          <div
            style={{
              marginTop: "var(--s-5)",
              paddingTop: "var(--s-4)",
              borderTop: "1px solid var(--rule-hair)",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "var(--s-3)",
            }}
          >
            <p
              style={{
                fontSize: "var(--text-13)",
                color: "var(--ink-3)",
                lineHeight: "var(--lead-text)",
                maxWidth: 560,
                margin: 0,
              }}
            >
              {resolvedMetricDef.description ??
                `${resolvedMetricDef.name} scores by government type, ${year}.`}
            </p>
            <p
              style={{
                fontWeight: "var(--weight-label)" as React.CSSProperties["fontWeight"],
                fontSize: "var(--text-12)",
                color: "var(--ink-2)",
                margin: 0,
                alignSelf: "flex-end",
              }}
            >
              Source: {resolvedMetricDef.sourceName ?? resolvedMetricDef.name} · Civica
            </p>
          </div>
        )}

        {/* ── Methodology accordion ── */}
        <div
          style={{
            marginTop: "var(--s-10)",
            borderTop: "1px solid var(--rule-hair)",
            paddingTop: "var(--s-5)",
          }}
        >
          <Disclosure look="line" summary="Methodology and data notes">
              <p style={{ marginBottom: "var(--s-3)" }}>
                Each dot represents one country. Dots are randomly jittered
                vertically within each row to reduce overplotting. The shaded
                band shows the interquartile range (Q1–Q3) for each government
                type group; the vertical tick marks the median.
              </p>
              <p style={{ marginBottom: "var(--s-3)" }}>
                Government type classifications follow the Civica taxonomy,
                derived from constitutional documents, IPU Parline, and
                Wikidata. Countries with fewer than 3 data points in a category
                are excluded from band calculations.
              </p>
              <p style={{ marginBottom: "var(--s-3)" }}>
                Data shown for the selected year uses the most recent available
                observation at or before that year. Observations more than 5
                years old are shown at reduced opacity and marked as stale.
              </p>
              <p style={{ margin: 0 }}>
                <strong>Correlation ≠ causation.</strong> Outcome differences
                across government types may reflect confounding factors
                including GDP, geography, colonial history, and regional
                norms — not institutional design alone.
              </p>
          </Disclosure>
        </div>
      </section>

      {/* ── Country detail panel ── */}
      {selectedCountry && (
        <DetailPanel
          detail={selectedCountry}
          onClose={() => setSelectedCountry(null)}
          isDesktop={isDesktop}
        />
      )}
    </>
  );
}

export default OutcomesExplorer;
