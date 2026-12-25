/**
 * Phase 5.10 polish — public-facing event card with full detail.
 *
 * Renders the same content as `/admin/pulse-review/[id]` minus the
 * decision form. Used on `/civica-index/pulse-changelog` so reviewers
 * and the public see the same evidence — full transparency.
 *
 * Each card has `id={`evt-${event.id}`}` so per-driving-event links
 * from country panels can deep-link via `#evt-...`.
 */

import { IntentLink } from "@/components/IntentLink";
import { SourceDot } from "@/components/SourceDot";
import {
  categoryLabel,
  dimensionLabel,
  severityTierLabel,
  signedSeverity,
} from "@/lib/pulse/v2/labels";
import type { PulseV2ChangelogRow } from "@/lib/db/queries-pulse-v2";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { DataTable } from "@/components/editorial/DataTable";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";
import { Tag, type TagTone } from "@/components/editorial/Tag";
import { Disclosure } from "@/components/editorial/Disclosure";

/**
 * What a card draws of an event. The stored row also carries the identity of
 * its evidence and of every run, for the record and the public API; two thirds
 * of the page would be those, which no reader sees.
 */
export interface PulseEventCard
  extends Pick<
    PulseV2ChangelogRow,
    | "id"
    | "eventDate"
    | "country"
    | "category"
    | "dimension"
    | "severityTier"
    | "severityValue"
    | "classifierAgreement"
    | "classifierRuns"
    | "corroborationConfidence"
    | "legacyInformationContextPresent"
    | "publicationOrigin"
    | "headline"
    | "description"
    | "aiSummary"
  > {
  sourceDetail: Pick<PulseV2ChangelogRow["sourceDetail"][number], "sourceId" | "sourceName" | "sourceType" | "sourceUrl">[];
}

function formatEventDate(d: string): string {
  return formatPublicDate(d, "long");
}

/** Strip the "- HEADLINE (Click to expand Image" lead, drop standalone
 *  © / Getty Images credit lines, render paragraphs separately. */
function cleanDescriptionParagraphs(raw: string, headline: string): string[] {
  if (!raw) return [];
  let text = raw;
  const lead = `- ${headline}`;
  if (text.startsWith(lead)) text = text.slice(lead.length);
  text = text.replace(/\(Click to expand Image\b/gi, "");
  text = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  return text
    .split(/\n\n+/)
    .map((p) => p.replace(/\s+\n/g, "\n").trim())
    .filter((p) => {
      if (p.length === 0) return false;
      if (/^©\s/.test(p)) return false;
      if (/Getty Images$/.test(p) && p.length < 220) return false;
      if (/^Click to expand /i.test(p)) return false;
      return true;
    });
}

/** "Moderate −3": the tier's name and its signed value, with one sign between them. */
const severityWords = (...[tier, value]: [Parameters<typeof severityTierLabel>[0], Parameters<typeof signedSeverity>[0]]) =>
  `${severityTierLabel(tier).replace(/\s*[+−-]$/, "")} ${signedSeverity(value)}`;

export function PulseEventDetailCard({
  event,
}: {
  event: PulseEventCard;
}) {
  const paragraphs = cleanDescriptionParagraphs(
    event.description,
    event.headline,
  );
  const providerTaggedClassifyRuns = event.classifierRuns.filter(
    (run) => run.provider && run.model && !run.confidence,
  );
  const currentEnsembleShape =
    providerTaggedClassifyRuns.length >= 2 &&
    event.classifierRuns.some((run) => run.confidence !== undefined);
  const agreementLabel = currentEnsembleShape
    ? event.classifierAgreement === "all"
      ? `${providerTaggedClassifyRuns.length}/${providerTaggedClassifyRuns.length} classify consensus`
      : event.classifierAgreement === "two_of_three"
        ? `Majority classify consensus`
        : "No classify consensus"
    : event.classifierAgreement === "all"
      ? "Recorded agreement: high"
      : event.classifierAgreement === "two_of_three"
        ? "Recorded agreement: partial"
        : "Recorded agreement: unresolved";
  const unresolved = event.category === "none";

  const severity =
    !unresolved && event.severityTier !== null && event.severityValue !== null
      ? severityWords(event.severityTier, event.severityValue)
      : null;

  return (
    <Disclosure
      id={`evt-${event.id}`}
      className="pulse-event"
      summary={
        <>
          <span className="pulse-event__where">
            <b>{event.country.name}</b>
            {formatEventDate(event.eventDate)}
          </span>
          <span className="pulse-event__headline" dir="auto">{event.headline}</span>
          <span className="pulse-event__result">
            {[dimensionLabel(event.dimension), severity].filter(Boolean).join(", ")}
            <span>{agreementLabel}</span>
            <PublicationState origin={event.publicationOrigin} />
          </span>
        </>
      }
    >
      <DefinitionRows
        rows={[
          ...(event.aiSummary ? [{ term: "Summary", value: event.aiSummary, note: "AI summary, Claude Haiku" }] : []),
          { term: "Classified as", value: unresolved ? "Unresolved candidate" : categoryLabel(event.category) },
          {
            term: "Corroboration weight",
            value: (event.corroborationConfidence ?? 0).toFixed(2),
            note: `Heuristic, not a probability${event.legacyInformationContextPresent ? ". Legacy unversioned context retained for audit" : ""}`,
          },
          ...(event.sourceDetail.length > 0
            ? [
                {
                  term: "Sources",
                  value: (
                    <>
                      {event.sourceDetail.map((src, i) => (
                        <div key={i}>
                          {src.sourceUrl ? (
                            <a href={src.sourceUrl} target="_blank" rel="noopener noreferrer">
                              {src.sourceName}
                            </a>
                          ) : (
                            src.sourceName
                          )}
                          <SourceDot source={src.sourceId} retrievedAt={null} /> {src.sourceType}
                        </div>
                      ))}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />

      {paragraphs.length > 0 ? (
        <Disclosure look="line" summary="Source description" meta={`${paragraphs.length} ${paragraphs.length === 1 ? "paragraph" : "paragraphs"}`}>
          <div className="pulse-event__text" dir="auto">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </Disclosure>
      ) : null}

      {event.classifierRuns.length > 0 ? (
        <Disclosure look="line" summary="Classifier runs" meta={`${event.classifierRuns.length} ${event.classifierRuns.length === 1 ? "pass" : "passes"}`}>
          <DataTable
            caption="Classifier runs"
            captionHidden
            narrow="stack"
            rows={event.classifierRuns}
            rowKey={(run) => String(run.run)}
            columns={[
              {
                id: "model",
                label: "Model",
                cell: (run) =>
                  run.model ? [run.provider, run.model].filter(Boolean).join(", ") : `Run ${run.run}, temperature ${run.temp}`,
              },
              { id: "category", label: "Category", cell: (run) => categoryLabel(run.category) },
              { id: "dimension", label: "Dimension", cell: (run) => dimensionLabel(run.dimension) },
              { id: "severity", label: "Severity", cell: (run) => severityWords(run.severityTier, run.severityValue) },
              { id: "rationale", label: "Reason given", cell: (run) => run.rationale },
            ]}
          />
        </Disclosure>
      ) : null}

      <p className="pulse-event__links">
        <IntentLink href={`/country/${event.country.slug}`}>{event.country.name} in the Atlas</IntentLink>
        <a href={`#evt-${event.id}`}>Link to this event</a>
      </p>
    </Disclosure>
  );
}

const PUBLICATION: Record<string, { tone: TagTone; label: string }> = {
  human_rejected: { tone: "danger", label: "Human rejected" },
  legacy_rejected_unverified: { tone: "warning", label: "Rejected, origin unverified" },
  legacy_quarantined: { tone: "warning", label: "Legacy quarantine, not reviewed" },
  queued: { tone: "warning", label: "Queued for review" },
  human_edited: { tone: "success", label: "Human edited" },
  human_approved: { tone: "success", label: "Human approved" },
};

/** Who let it through. Anything without a person behind it says so in plain words, with no mark. */
function PublicationState({ origin }: { origin: PulseV2ChangelogRow["publicationOrigin"] }) {
  const state = PUBLICATION[origin];
  return state ? <Tag tone={state.tone}>{state.label}</Tag> : <span>Auto-published</span>;
}
