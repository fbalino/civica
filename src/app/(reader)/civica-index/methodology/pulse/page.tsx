import { formatPublicDate } from "@/lib/i18n/presentation";
import type { Metadata } from "next";
import Link from "next/link";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import { CiteAccordion } from "@/components/cite/CiteAccordion";
import { MarkdownContent } from "@/components/content/MarkdownContent";
import { pulse, disputeSla } from "@/lib/content/site-state";
import { CURRENT_PULSE_RUNTIME_METHOD } from "@/lib/pulse/v2/runtime-contract";
import { CURRENT_PULSE_NUMERIC_PUBLICATION_POLICY } from "@/lib/pulse/v2/public-numeric-policy";
import { PULSE_EVENT_ONTOLOGY } from "@/lib/pulse/v2/event-ontology";
import { PULSE_CLASSIFICATION_RETRY_POLICY } from "@/lib/pulse/v2/classification-state";
import {
  loadPulseSourceCoverageReport,
  type PulseFeedCoverage,
  type PulseSourceCoverageReport,
} from "@/lib/pulse/v2/source-coverage";
import { rethrowDatabaseFailure } from "@/lib/platform/cached-render";
import { publisherLink } from "@/lib/rights/publisher-links";
import { Notice } from "@/components/editorial/Notice";

// Served from the page cache, which operations.refresh-pages rebuilds. The 30
// days are a safety net; "Page caching" in AGENTS.md has the rule.
export const revalidate = 2592000;

export const metadata: Metadata = {
  title: "Civica Pulse Methodology — Experimental Event Ledger",
  // PUBLIC_CLAIM: metadata.pulse-methodology
  description:
    "How Civica's experimental Pulse ledger ingests, classifies, reviews, and scores governance-relevant events without claiming a live or continuous governance measure.",
  alternates: {
    canonical: "https://civicaatlas.org/civica-index/methodology/pulse",
  },
  other: {
    "civica:pulse-numeric-policy": CURRENT_PULSE_NUMERIC_PUBLICATION_POLICY.id,
    "civica:methodology-version":
      CURRENT_PULSE_NUMERIC_PUBLICATION_POLICY.methodVersion,
    "civica:numeric-standing":
      CURRENT_PULSE_NUMERIC_PUBLICATION_POLICY.publicStatus,
  },
};

const SECTIONS = [
  { id: "what-pulse-is", label: "What the Pulse is" },
  { id: "research-charter", label: "Research charter" },
  { id: "what-pulse-is-not", label: "What the Pulse is not" },
  { id: "sources", label: "Sources" },
  { id: "daily-pipeline", label: "Pipeline and schedule" },
  { id: "clustering-coverage", label: "Clustering coverage" },
  { id: "source-independence", label: "Source independence" },
  { id: "version-identity", label: "Version identity" },
  { id: "independent-decisions", label: "Decision ledger" },
  { id: "evidence-identity", label: "Evidence identity" },
  { id: "event-categories", label: "Event ontology" },
  { id: "disambiguation", label: "Disambiguation" },
  { id: "cascade-model", label: "Cascade model" },
  { id: "classification-confidence", label: "Classification signals" },
  { id: "asymmetric-scoring", label: "Asymmetric scoring" },
  { id: "press-freedom-rule", label: "Information context" },
  { id: "decay", label: "Decay" },
  { id: "bounds", label: "Bounds" },
  { id: "coverage-limitations", label: "Coverage limitations" },
  { id: "observability", label: "Observability states" },
  { id: "known-limitations", label: "Known limitations" },
  { id: "corrections", label: "Corrections" },
  { id: "cite", label: "Cite this page" },
];

const SOURCE_LABELS: Record<string, string> = {
  amnesty: "Amnesty International",
  civicus_monitor: "CIVICUS Monitor",
  gdelt: "GDELT",
  hrw: "Human Rights Watch",
};

function utcMinute(value: string | null): string {
  if (!value) return "not observed";
  return formatPublicDate(value, "dateTime");
}

function feedLabel(feed: PulseFeedCoverage): string {
  return SOURCE_LABELS[feed.sourceIds[0]] ?? feed.feedId;
}

function rightsProse(feed: PulseFeedCoverage): string {
  if (feed.rights.length === 0) return "no source contract";
  return feed.rights
    .map((right) => {
      const license = right.licenseId.startsWith("PUBLISHER-TERMS-PENDING")
        ? "publisher terms review pending"
        : right.licenseId;
      const label = `${license}; export ${right.publicExport}`;
      const { sourceId, termsUrl, reviewStatus } = right;
      if (termsUrl === null || reviewStatus === "missing") return label;
      return `[${label}](${publisherLink({ sourceId, termsUrl, reviewStatus }).href})`;
    })
    .join("; ");
}

function coverageRecords(feeds: PulseFeedCoverage[]): string {
  if (feeds.length === 0) {
    return "_No feed currently satisfies the operating-feed contract._";
  }
  return feeds
    .map((feed) => {
      const retrieval = `${feed.retrieval.successfulRuns} successful / ${feed.retrieval.failedRuns} failed retained runs; latest ${utcMinute(feed.retrieval.latestAttemptAt)}; fetched ${feed.retrieval.latestFetched ?? "unknown"}, yielded ${feed.retrieval.latestYield ?? "unknown"}, inserted ${feed.retrieval.latestInserted ?? "unknown"}`;
      const evidence = `${feed.evidence.retainedRows} rows; latest ${utcMinute(feed.evidence.lastDataAt)}`;
      const languages = feed.evidence.languages.length
        ? feed.evidence.languages
            .map((language) =>
              language === "und" ? "und (not declared)" : language,
            )
            .join(", ")
        : "none observed";
      const scope = `${languages}; ${feed.evidence.observedJurisdictions} resolved jurisdictions; ${feed.evidence.unresolvedJurisdictionRows} unresolved rows`;
      return `#### ${feedLabel(feed)}\n\n- **Role:** ${feed.role}\n- **Retrieval and yield:** ${retrieval}\n- **Retained evidence:** ${evidence}\n- **Observed scope:** ${scope}\n- **Rights:** ${rightsProse(feed)}\n- **Known blind spot:** ${feed.blindSpots.join("; ")}`;
    })
    .join("\n\n");
}

function stateList(feeds: PulseFeedCoverage[], unavailable: string): string {
  if (feeds.length === 0) return unavailable;
  return feeds
    .map((feed) => `**${feedLabel(feed)}** — ${feed.stateReason}`)
    .join("; ");
}

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  deepseek: "DeepSeek",
  glm: "Zhipu GLM",
  moonshot: "Moonshot",
  openai: "OpenAI",
  xai: "xAI",
};

const REVIEW_TIER_LABELS: Record<string, string> = {
  high_pos: "high-positive classifications",
  severe_neg: "severe-negative classifications",
  catastrophic_neg: "catastrophic-negative classifications",
};

function proseList(values: string[]): string {
  if (values.length <= 1) return values[0] ?? "";
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
}

function engineProse(engine: { provider: string; model: string }): string {
  return `${PROVIDER_LABELS[engine.provider] ?? engine.provider} \`${engine.model}\``;
}

function cronTime(cron: string): string {
  const [minute, hour] = cron.split(/\s+/).map(Number);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export default async function PulseMethodologyPage() {
  const method = CURRENT_PULSE_RUNTIME_METHOD;
  let sourceCoverage: PulseSourceCoverageReport | null = null;
  try {
    sourceCoverage = await loadPulseSourceCoverageReport();
  } catch (error) {
    // Never cache a feed-state block rendered without its data (PLT-033).
    rethrowDatabaseFailure(error);
    console.error("Pulse methodology source coverage unavailable", error);
  }
  const operatingFeeds =
    sourceCoverage?.feeds.filter(({ state }) => state === "operating") ?? [];
  const degradedFeeds =
    sourceCoverage?.feeds.filter(({ state }) => state === "degraded") ?? [];
  const inactiveFeeds =
    sourceCoverage?.feeds.filter(({ state }) => state === "inactive") ?? [];
  // Pre-computed helpers materialised at the call site (Phase 5
  // §3.2). Keys must match the validator's per-file allowlist in
  // scripts/validate-content-templates.ts.
  const ctx = {
    methodologyVersion: method.version,
    ontologyVersion: PULSE_EVENT_ONTOLOGY.id,
    ontologyCategoryCount: PULSE_EVENT_ONTOLOGY.categories.length,
    sourceCoverageGeneratedAt: sourceCoverage
      ? utcMinute(sourceCoverage.generatedAt)
      : "an unavailable runtime check",
    operatingSourceCoverageRecords: coverageRecords(operatingFeeds),
    degradedFeedsProse: sourceCoverage
      ? stateList(degradedFeeds, "None in the current check.")
      : "Runtime coverage is unavailable; no feed should be inferred to be operating.",
    inactiveFeedsProse: sourceCoverage
      ? stateList(inactiveFeeds, "None in the current check.")
      : "Runtime coverage is unavailable.",
    classifyVotersProse: proseList(
      method.providers.classify.engines.map(engineProse),
    ),
    verifierProse: engineProse(method.providers.verify.engine),
    subjectAttributorProse: engineProse(method.providers.subject.engine),
    reviewTiersProse: proseList(
      method.publicationPolicy.reviewGates.absoluteSeverityTiers.map(
        (tier) => REVIEW_TIER_LABELS[tier] ?? tier,
      ),
    ),
    reviewSlaVersion: method.reviewServiceLevel.version,
    reviewSlaTargetsProse: `catastrophic-negative items within ${method.reviewServiceLevel.targets.critical.dueAfterMs / 3_600_000} hours; severe-negative and high-positive items within ${method.reviewServiceLevel.targets.urgent.dueAfterMs / 3_600_000} hours; and other queued items within ${method.reviewServiceLevel.targets.standard.dueAfterMs / 86_400_000} days`,
    weakConfidenceThreshold:
      method.publicationPolicy.reviewGates.verifierObjectionWithWeakConsensus
        .selfConfidenceBelow,
    classificationMaxAttempts: PULSE_CLASSIFICATION_RETRY_POLICY.maxAttempts,
    classificationInitialRetryMinutes:
      PULSE_CLASSIFICATION_RETRY_POLICY.initialDelayMs / 60_000,
    classificationMaximumRetryHours:
      PULSE_CLASSIFICATION_RETRY_POLICY.maxDelayMs / 3_600_000,
    scheduleProse: proseList(
      method.cadence.stages.map((stage) => {
        const operation = stage.operations.join("/").replaceAll("_", " ");
        return stage.cron
          ? `${operation} at ${cronTime(stage.cron)}`
          : `${operation} (operator-run, not on Vercel cron)`;
      }),
    ),
    clusterIdentityVersion: method.clustering.identityNormalization.version,
    clusterEmbeddingModel: method.clustering.semantic.model,
    clusterWindowHours: method.clustering.dateWindowHours,
    clusterSemanticThreshold: method.clustering.semantic.threshold,
    clusterSemanticOnlyThreshold:
      method.clustering.semantic.unanchoredThreshold,
    clusterLexicalThreshold: method.clustering.lexicalFallback.threshold,
    clusterLexicalAnchorThreshold:
      method.clustering.lexicalFallback.anchorOverlapThreshold,
    sourceIndependenceVersion: method.corroboration.sourceIndependence.version,
    sourceIndependencePrecisionPct:
      method.corroboration.sourceIndependence.reviewedPairThresholds.precision *
      100,
    sourceIndependenceRecallPct:
      method.corroboration.sourceIndependence.reviewedPairThresholds.recall *
      100,
    observabilityMinFeeds: method.observability.minimumObservedFeedFamilies,
    observabilityMinDocuments: method.observability.minimumRetainedDocuments,
    scoreWindowDays: method.numericDeltas.trailingWindowDays,
    deltaLowerBound: method.numericDeltas.boundsPerDimension.lower,
    deltaUpperBound: `+${method.numericDeltas.boundsPerDimension.upper}`,
  };

  const state = { pulse, disputeSla };

  return (
    <MethodologyLayout
      header={{
        title: "Pulse methodology",
        breadcrumbs: [{ label: "Civica Index", href: "/civica-index" }, { label: "Methodology", href: "/civica-index/methodology" }, { label: "Pulse" }],
        description: (
          <>
            An experimental ledger of governance-relevant events, model-assisted classifications, source links, and
            review state.
          </>
        ),
      }}
      facts={[
        <>{pulse.status === "beta" ? "Beta, method " : "Method "}<code>{CURRENT_PULSE_NUMERIC_PUBLICATION_POLICY.methodVersion}</code></>,
        "Classification paused since December 13, 2026",
      ]}
      items={SECTIONS}
    >
      <p>
          Civica Pulse is a log of events that bear on how a country is governed, such as a court being curtailed or an
          election being postponed, gathered from specialist monitors and news and sorted with the help of AI models.
          It exists to test whether dated, sourced events add something useful between the releases of established
          datasets, which often arrive a year apart.
        </p>

        <Notice tone="warning">
          <strong>This is an experimental system.</strong> Its classifications and numerical effects
          have not completed independent review and should not be treated as established measurements. The models now
          in use have not completed representative evaluation, and the published test on historical cases was run before they were adopted, so it does
          not show that the method works.
        </Notice>

        <p>
        Estimated effects on individual dimensions of governance are
        published only as experimental heuristics, meaning rules of thumb, and only through the API. Collecting reports and scoring are scheduled daily, but grouping and classifying new reports has been paused since December 13, 2026. What you see comes from the last completed run, not from a
        live or continuous measure of governance.
      </p>

      {/* Markdown body — content/methodology-pulse.md is the prose
            source of truth for sections 1–15. Wrapped in
            .editorial-section so descendant h2/p/ul/table inherit
            shells.css typography. Per content-templating audit
            v1.0 §3.5. */}
        <section className="editorial-section">
          <MarkdownContent
            file="content/methodology-pulse.md"
            stats={null}
            state={state as unknown as Record<string, unknown>}
            ctx={ctx}
          fold={{ keep: 1, open: ["known-limitations"] }}
          />
        </section>

        <section
          className="editorial-section"
          id="cite"
        >
          <CiteAccordion
          heading
            subject="Civica Atlas Methodology — Pulse methodology (Beta)"
            pageTitle="Pulse methodology"
            url="https://civicaatlas.org/civica-index/methodology/pulse"
            dataVintage={method.feeds.observedEvidence.observedThrough}
          />
        </section>

        <nav
          className="editorial-footer-nav"
          aria-label="Methodology navigation"
        >
          <Link href="/civica-index/methodology">
            ← Civica Index methodology
          </Link>
          <Link href="/civica-index/methodology/pulse/backtest">
            Backtest report →
          </Link>
          <Link href="/civica-index/pulse-changelog">Pulse changelog</Link>
          <Link href="/civica-index/corrections">Corrections form</Link>
        </nav>
      </MethodologyLayout>
  );
}
