import type { PulseCodingSubmissionEnvelope } from "@/lib/pulse/v2/coding-workspace";
import { Tag } from "@/components/editorial/Tag";
import { DefinitionRows } from "@/components/editorial/DefinitionRows";

export function SubmissionSummary({ submission, label }: { submission: PulseCodingSubmissionEnvelope; label: string }) {
  return (
    <article className="admin-card coding-submission-summary">
      <div className="coding-builder-head">
        <div>
          <p className="admin-eyebrow">{label}</p>
          <h2 className="admin-section-title">{submission.coderId}</h2>
        </div>
        <Tag tone="success">Locked</Tag>
      </div>
      <DefinitionRows
            rows={[
              { term: "Outcome", value: submission.answer.packetOutcome.replaceAll("_", " ") },
              { term: "Observation", value: submission.answer.observationState.replaceAll("_", " ") },
              { term: "Rationale", value: submission.answer.observationRationale },
              { term: "Events", value: submission.answer.events.length },
              { term: "Candidates", value: submission.answer.candidateEvents.length },
            ]}
          />
      {submission.answer.events.map((event) => (
        <section className="coding-summary-event" key={event.eventId}>
          <h3 className="coding-subheading">{event.eventId}</h3>
          <p className="admin-fact-note">{event.eventDate} · {event.retrievalStatus.replaceAll("_", " ")}</p>
          {event.annotation.labels.map((assertion) => (
            <div className="coding-summary-label" key={`${event.eventId}-${assertion.facetId}`}>
              <Tag>{assertion.categoryId.replaceAll("_", " ")}</Tag>
              <span>{assertion.effectDirection} · {assertion.severity}</span>
              <p>{assertion.rationale}</p>
            </div>
          ))}
        </section>
      ))}
      {submission.answer.coderNotes ? <p className="admin-prose-muted">{submission.answer.coderNotes}</p> : null}
    </article>
  );
}
