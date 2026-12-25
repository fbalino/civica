import type { ReactNode } from "react";

import { SourceDot } from "@/components/SourceDot";
import { buildAlmanac, leavesInOrder, type Subject, type Theme } from "@/lib/almanac/build";
import { ALSO_SHOWN } from "@/lib/almanac/reconcile";
import { leavesOf, type Row } from "@/lib/almanac/rows";
import { AlsoShown, differs, type ReconciledFacts } from "./AlmanacFigure";
import { AlmanacReader } from "./AlmanacReader";
import { AlmanacFeature, AlmanacLead, AlmanacRow, AlmanacTable } from "./AlmanacRow";
import type { ThumbSubject } from "./ThumbIndex";
import { Unfold } from "./Unfold";
import "@/components/charts/inline";
import "./almanac.css";

export interface AlmanacProps {
  /** The place, for sentences about what is missing. */
  place: string;
  /** The stored Factbook sections of one place, by name. */
  sections: Readonly<Record<string, unknown>>;
  /** Subjects and headings the page prints whole before the Almanac, by id. They are not repeated. */
  toldAbove?: readonly string[];
  /** Where those headings are: `{ href: "#courts", label: "Courts" }`. */
  aboveIn?: { href: string; label: string };
  /** The resolver's outcomes, for the keys in `ALMANAC_FACT_KEYS`. */
  facts?: ReconciledFacts;
  /** When the Factbook edition was archived. */
  retrievedAt: string;
  /** Something to say at the top of a subject, by its id. */
  remarks?: Readonly<Record<string, ReactNode>>;
}

const counted = (count: number) => `${count} ${count === 1 ? "fact" : "facts"}`;

/** Where each theme starts and which facts differ, as places along the subject. */
function thumbSubject(subject: Subject, facts: ReconciledFacts): ThumbSubject {
  const order = leavesInOrder(subject);
  const place = (index: number) => Math.round(((index + 0.5) / order.length) * 1000) / 1000;
  const first = (theme: Theme) => [...theme.columns.flat(), ...theme.wide].flatMap(leavesOf)[0]?.id;
  return {
    id: subject.id,
    label: subject.title,
    count: subject.count,
    themes: subject.themes.filter(({ title }) => title).map((theme) => ({ id: theme.id, label: theme.title, at: place(order.findIndex(({ id }) => id === first(theme))) })),
    marks: order.flatMap((leaf, i) => (differs(leaf, facts) ? [place(i)] : [])),
  };
}

const Rows = ({ rows, facts, heading }: { rows: readonly Row[]; facts: ReconciledFacts; heading: string }) =>
  rows.map((row) => {
    const also = ALSO_SHOWN[row.label.toLowerCase()];
    return (
      <AlmanacRow key={row.id} row={row} facts={facts} unnamed={row.label === heading}>
        {also ? <AlsoShown {...also} facts={facts} /> : null}
      </AlmanacRow>
    );
  });

function ThemeBody({ theme: { columns, wide }, facts, heading }: { theme: Theme; facts: ReconciledFacts; heading: string }) {
  const filled = columns.filter((rows) => rows.length > 0);
  return (
    <>
      {filled.length > 0 ? (
        <div className="almanac-columns" data-single={filled.length === 1 ? "" : undefined}>
          {filled.map((rows, i) => <dl key={i}><Rows rows={rows} facts={facts} heading={heading} /></dl>)}
        </div>
      ) : null}
      {wide.map((row) => (row.kind === "table" ? <AlmanacTable key={row.id} row={row} facts={facts} /> : null))}
    </>
  );
}

function ThemeSection({ theme, facts, subject }: { theme: Theme; facts: ReconciledFacts; subject: string }) {
  if (!theme.title) return <ThemeBody theme={theme} facts={facts} heading={subject} />;
  return (
    <section className="almanac-theme" id={theme.id}>
      {theme.folded ? (
        <Unfold
          heading={4}
          name={theme.title}
          closedLabel={<><span>{theme.title}</span><span className="almanac-year">{counted(theme.count)}</span></>}
          about={theme.folded}
        >
          <ThemeBody theme={theme} facts={facts} heading={theme.title} />
        </Unfold>
      ) : (
        <>
          <h4>{theme.title}</h4>
          <ThemeBody theme={theme} facts={facts} heading={theme.title} />
        </>
      )}
    </section>
  );
}

function SubjectSection({ subject, facts, retrievedAt, remark, aboveIn }: { subject: Subject; facts: ReconciledFacts; retrievedAt: string; remark?: ReactNode } & Pick<AlmanacProps, "aboveIn">) {
  const { id, title, count, lead, features, themes, elsewhere, above } = subject;
  const rest = (
    <>
      {themes.map((theme) => <ThemeSection key={theme.id} theme={theme} facts={facts} subject={title} />)}
      {above.length > 0 ? (
        <p className="almanac-elsewhere">
          Printed above{aboveIn ? <>, in <a href={aboveIn.href}>{aboveIn.label}</a></> : null}:{" "}
          {above.map((entry, i) => <span key={entry.id} id={entry.id}>{i > 0 ? ", " : null}{entry.label}</span>)}.
        </p>
      ) : null}
      {elsewhere.length > 0 ? (
        <p className="almanac-elsewhere">
          The Factbook also files here:{" "}
          {elsewhere.map((entry, i) => (
            <span key={entry.id} id={entry.id}>
              {i > 0 ? ", " : null}
              <a href={entry.href}>{entry.label}</a> (in {entry.subject})
            </span>
          ))}
          .
        </p>
      ) : null}
    </>
  );
  const opens = lead.length + features.length > 0;
  const more = themes.length + elsewhere.length + above.length > 0;
  return (
    // The page has sections of its own on some of these subjects.
    <section className="almanac-subject" id={id} aria-label={`Almanac: ${title}`}>
      <header>
        <h3>{title}</h3>
        <p>
          {counted(count)}, CIA World Factbook
          <SourceDot source="cia_factbook" retrievedAt={retrievedAt} />
        </p>
      </header>
      {remark}
      {lead.length > 0 ? <dl className="almanac-leads">{lead.map((figure) => <AlmanacLead key={figure.leaf.id} figure={figure} facts={facts} />)}</dl> : null}
      {features.length > 0 ? <dl className="almanac-features" data-single={features.length === 1 ? "" : undefined}>{features.map((row) => <AlmanacFeature key={row.id} row={row} facts={facts} />)}</dl> : null}
      {opens && more ? (
        <Unfold when="narrow" closedLabel={themes.some(({ folded }) => folded) ? "Show the rest by theme" : `Show all ${counted(count)}`} openLabel="Show fewer">{rest}</Unfold>
      ) : (
        rest
      )}
    </section>
  );
}

/**
 * The Factbook of one place as something to move around in: one subject after
 * another, each opening with its few most telling figures. A value Civica
 * reconciles names its publisher; every other value is the Factbook's own, and
 * none is left out.
 */
export function Almanac({ place, sections, toldAbove, aboveIn, facts = {}, retrievedAt, remarks }: AlmanacProps) {
  const { subjects, count, missing } = buildAlmanac(sections, toldAbove);
  const gaps =
    missing.length > 0 ? (
      <p className="almanac-missing">
        The Factbook prints nothing for {place} under{" "}
        {missing.map(({ id, title }, i) => (
          <span key={id} id={id}>
            {i === 0 ? null : i === missing.length - 1 ? " or " : ", "}
            {title}
          </span>
        ))}
        . That is a gap in the source, and says nothing about the subject itself.
      </p>
    ) : null;
  if (subjects.length === 0) return gaps;
  return (
    <AlmanacReader subjects={subjects.map((subject) => thumbSubject(subject, facts))} count={count}>
      {subjects.map((subject) => (
        <SubjectSection key={subject.id} subject={subject} facts={facts} retrievedAt={retrievedAt} remark={remarks?.[subject.id]} aboveIn={aboveIn} />
      ))}
      {gaps}
    </AlmanacReader>
  );
}
