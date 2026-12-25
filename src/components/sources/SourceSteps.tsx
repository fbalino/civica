import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import "./sources.css";

/** The resolver's steps for this fact, in its own order and in plain words. */
export function SourceSteps({ steps }: { steps: FactSourcePanel["comparison"]["steps"] }) {
  return (
    <ol className="source-steps">
      {steps.map((step) => (
        <li key={step.code}>
          <b>{step.title}</b>
          <span>{step.sentence}</span>
        </li>
      ))}
    </ol>
  );
}
