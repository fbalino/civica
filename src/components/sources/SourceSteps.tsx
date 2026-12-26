import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import "./sources.css";

type Step = FactSourcePanel["comparison"]["steps"][number];

/** The resolver's steps for this fact, in its own order and in plain words. `here` adds what a step did to one example. */
export function SourceSteps({ steps }: { steps: readonly (Step & { here?: string })[] }) {
  return (
    <ol className="source-steps">
      {steps.map((step) => (
        <li key={step.code}>
          <b>{step.title}</b>
          <span>{step.sentence}</span>
          {step.here ? <span className="source-steps__here">{step.here}</span> : null}
        </li>
      ))}
    </ol>
  );
}
