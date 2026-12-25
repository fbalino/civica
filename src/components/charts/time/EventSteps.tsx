import type { CSSProperties } from "react";

export interface EventStepsProps {
  /** The ordered stages, the same for every item on the page. */
  steps: readonly string[];
  /** Position of the current stage, or null when the record does not say. */
  current: number | null;
  /** What moves through the stages, for screen readers: "Progress of the Clean Water Bill". */
  label: string;
}

/**
 * Where one thing stands in a fixed sequence, such as a bill in a
 * legislature. Small enough to repeat in a list: no figure, no tab stop. Each
 * name shares a cell with its dot; when there is no room for the names, a
 * segmented bar and one sentence say the same.
 */
export function EventSteps({ steps, current, label }: EventStepsProps) {
  const known = current !== null && current >= 0 && current < steps.length ? current : null;
  const state = (i: number) => (known === null ? "unknown" : i < known ? "earlier" : i === known ? "current" : "later");
  const spoken = { earlier: "earlier stage", current: "current stage", later: "later stage", unknown: "" } as const;
  return (
    <div className="event-steps" style={{ "--event-steps": steps.length } as CSSProperties}>
      <p className="event-steps__summary" aria-hidden={known === null ? undefined : true} data-unknown={known === null ? "" : undefined}>
        {known === null ? "Stage not recorded" : <>Stage {known + 1} of {steps.length}: <strong>{steps[known]}</strong></>}
      </p>
      <ol aria-label={label}>
        {steps.map((step, i) => (
          <li key={step} data-state={state(i)} aria-current={i === known ? "step" : undefined}>
            <span className="event-steps__mark" aria-hidden="true" />
            <span className="event-steps__name">
              {step}
              {known === null ? null : <span className="sr-only">, {spoken[state(i)]}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
