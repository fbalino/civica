import type { ReactNode } from "react";

import "./answer-strip.css";

export interface Answer {
  /** Asked the same way on every country page: "Who governs". */
  question: string;
  /** A name or a date, set large. Null when Civica holds nothing: `absence` then says so. */
  answer: ReactNode | null;
  /** One or two sentences, with their source marks. */
  detail?: ReactNode;
  /** A second answer of the same weight, such as a head of state beside a head of government. */
  also?: { answer: ReactNode; detail?: ReactNode };
  /** A small figure between the answer and its detail, such as `SeatMeter`. */
  figure?: ReactNode;
  absence?: string;
}

/**
 * The four things a reader most often comes for, before anything else on the
 * page. There are always four, in the same places: a country without a
 * legislature or an election says so instead of losing the cell.
 */
export function AnswerStrip({ answers, source }: { answers: readonly [Answer, Answer, Answer, Answer]; /** The sources of all four, under them. */ source?: ReactNode }) {
  return (
    <section className="answer-strip" aria-label="In short">
      <dl>
        {answers.map(({ question, answer, figure, detail, also, absence = "Not on record" }) => (
          <div key={question} data-missing={answer === null ? "" : undefined}>
            <dt>{question}</dt>
            <dd className="answer-strip__answer">{answer ?? absence}</dd>
            {figure ? <dd>{figure}</dd> : null}
            {detail ? <dd className="answer-strip__detail">{detail}</dd> : null}
            {also ? <dd className="answer-strip__answer">{also.answer}</dd> : null}
            {also?.detail ? <dd className="answer-strip__detail">{also.detail}</dd> : null}
          </div>
        ))}
      </dl>
      {source ? <div className="answer-strip__source">{source}</div> : null}
    </section>
  );
}
