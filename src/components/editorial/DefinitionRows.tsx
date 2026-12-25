import type { ReactNode } from "react";

export interface DefinitionRow {
  term: ReactNode;
  value: ReactNode;
  /** Under the value: the year, the source, a caution. */
  note?: ReactNode;
  /** When two terms are the same words. */
  key?: string;
}

/** Names on the left, their values on the right. For one thing with many properties. */
export function DefinitionRows({ rows, columns = 1 }: { rows: readonly DefinitionRow[]; /** Two where the page is wide enough. */ columns?: 1 | 2 }) {
  return (
    <dl className={columns === 2 ? "definition-rows definition-rows--two" : "definition-rows"}>
      {rows.map(({ term, value, note, key }, index) => (
        <div key={key ?? (typeof term === "string" ? term : index)}>
          <dt>{term}</dt>
          <dd>
            {value}
            {note ? <span className="definition-rows__note">{note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
