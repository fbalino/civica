"use client";

import { Minus, Plus } from "lucide-react";
import { IntentLink } from "@/components/IntentLink";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/editorial/Button";
import { ClassMark } from "@/components/country/ClassMark";
import { NO_REGIME_CLASS } from "@/lib/country/regime-mark";

export interface BriefFact {
  label: string;
  /** A name or a date. Null: `detail` says why there is none. */
  value: ReactNode | null;
  detail: ReactNode;
  /** A small figure under the words. */
  figure?: ReactNode;
  /** Stands for two offices held by one person. */
  wide?: boolean;
}

export interface Brief {
  slug: string;
  name: string;
  classed: { label: string; color: string; round: boolean } | null;
  /** The year the class is for. */
  classYear: number | null;
  facts: readonly BriefFact[];
}

/**
 * A few countries side by side, each in one line of answers. On a phone the
 * first is open and the others open on request; without scripts all are.
 */
export function CountryBriefs({ briefs }: { briefs: readonly Brief[] }) {
  const base = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(briefs.slice(0, 1).map(({ slug }) => slug)));
  const toggle = (slug: string) => setOpen((now) => new Set(now.has(slug) ? [...now].filter((each) => each !== slug) : [...now, slug]));
  return (
    <ul className="briefs">
      {briefs.map(({ slug, name, classed, classYear, facts }) => (
        <li key={slug} data-open={open.has(slug) ? "" : undefined}>
          <div className="briefs__country">
            <h3>
              <ClassMark color={classed?.color ?? null} round={classed?.round} />
              <IntentLink href={`/country/${slug}`}>{name}</IntentLink>
            </h3>
            <p>{classed ? `${classed.label}${classYear ? ` in ${classYear}` : ""}, V-Dem` : NO_REGIME_CLASS}</p>
            <Button variant="quiet" className="briefs__open" aria-expanded={open.has(slug)} aria-controls={`${base}${slug}`} aria-label={`Offices, legislature and next vote of ${name}`} onClick={() => toggle(slug)}>
              {open.has(slug) ? <Minus aria-hidden /> : <Plus aria-hidden />}
            </Button>
          </div>
          <dl id={`${base}${slug}`}>
            {facts.map(({ label, value, detail, figure, wide }) => (
              <div key={label} data-wide={wide ? "" : undefined}>
                <dt>{label}</dt>
                {value === null ? null : <dd className="briefs__value">{value}</dd>}
                <dd>{detail}</dd>
                {figure ? <dd>{figure}</dd> : null}
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
