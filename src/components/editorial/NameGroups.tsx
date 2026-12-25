import type { ReactNode } from "react";

import { ChartArrival } from "@/components/charts";
import { BarCell } from "@/components/charts/distribution";
import { Disclosure } from "./Disclosure";
import "./name-groups.css";

export interface ListedName {
  id: string;
  name: string;
  href?: string;
  /** Beneath the name: "Since 1995". */
  note?: string;
}

export interface NameGroup {
  id: string;
  /** What the names share: a year, a region. */
  label: ReactNode;
  /** The count in words: "31 countries". */
  count: ReactNode;
  names: readonly ListedName[];
}

/** Names in as many columns as fit. */
export function NameColumns({ names }: { names: readonly ListedName[] }) {
  return (
    <ul className="name-columns">
      {names.map(({ id, name, href, note }) => (
        <li key={id}>
          {href ? <a href={href}>{name}</a> : name}
          {note ? <span>{note}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * A long list of names under a few headings, each folded into its count. The
 * counts are drawn as bars where they may be compared.
 */
export function NameGroups({ groups, bars = true, open = false }: { groups: readonly NameGroup[]; /** False where the counts say nothing about the world, as in a partial list. */ bars?: boolean; /** Unfold every group: the whole list is short. */ open?: boolean }) {
  const most = Math.max(1, ...groups.map(({ names }) => names.length));
  return (
    <ChartArrival className="name-groups">
      {groups.map(({ id, label, count, names }) => (
        <Disclosure
          key={id}
          open={open || undefined}
          summary={
            <span className="name-groups__head">
              <span>{label}</span>
              {bars ? (
                <BarCell value={names.length} max={most}>
                  {count}
                </BarCell>
              ) : (
                <span>{count}</span>
              )}
            </span>
          }
        >
          <NameColumns names={names} />
        </Disclosure>
      ))}
    </ChartArrival>
  );
}
