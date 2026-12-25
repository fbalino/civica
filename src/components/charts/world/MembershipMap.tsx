"use client";

import { useState, type ReactNode } from "react";

import { CHART_NEUTRAL } from "@/lib/charts/palette";
import { ChartFigure } from "../ChartFigure";
import type { WorldView } from "./layout";
import { MapExplorer, type KeyEntry } from "./MapExplorer";
import { BOUNDARIES, MapNotes } from "./MapNotes";
import type { MapCountry } from "./WorldMap";

export interface RosterMember {
  iso3: string;
  /** What the record says about the membership, such as "Joined 1995". */
  note?: string;
}

/**
 * Whether absence means anything. In a complete roster a country that is not
 * listed is not a member. In a partial one it is only not on record, and the
 * map never calls it a non-member.
 */
export type Roster =
  | { coverage: "complete"; members: readonly RosterMember[] }
  | { coverage: "partial"; members: readonly RosterMember[]; /** The organization's own count. */ publishedCount?: number };

export interface MembershipMapProps {
  id?: string;
  title: string;
  headingLevel?: 2 | 3 | 4;
  description?: ReactNode;
  source: ReactNode;
  notes?: ReactNode;
  countries: readonly MapCountry[];
  scopeLabel: string;
  roster: Roster;
  defaultView?: WorldView;
}

const WORDING = {
  complete: { member: "Member", absent: "Not a member" },
  partial: { member: "Member on record", absent: "Not recorded" },
} as const;

/** Who belongs to an organization, as far as the roster on record can say. */
export function MembershipMap({ id, title, headingLevel, description, source, notes, countries, scopeLabel, roster, defaultView }: MembershipMapProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const words = WORDING[roster.coverage];
  const partial = roster.coverage === "partial";
  const members = new Map(roster.members.map((member) => [member.iso3, member]));
  const sorted = [...countries].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const counted = sorted.filter(({ uncounted }) => !uncounted);
  const held = counted.filter(({ iso3 }) => members.has(iso3)).length;
  const stateOf = (iso3: string) => (members.has(iso3) ? "member" : "absent");
  const entries: KeyEntry[] = [
    { id: "member", label: words.member, fill: CHART_NEUTRAL, count: held },
    { id: "absent", label: words.absent, fill: partial ? "hatch" : "land", count: counted.length - held },
  ];
  const strays = roster.members.filter(({ iso3 }) => !countries.some((country) => country.iso3 === iso3)).length;
  return (
    <ChartFigure
      id={id}
      title={title}
      headingLevel={headingLevel}
      description={
        <>
          {partial ? (
            <p className="world-coverage">
              {roster.publishedCount === undefined
                ? `Part of the roster: ${roster.members.length} members are on record here.`
                : `Part of the roster: ${roster.members.length} of ${roster.publishedCount} members are on record here.`}{" "}
              A hatched country may be a member too.
            </p>
          ) : null}
          {description}
        </>
      }
      source={<>{source} {BOUNDARIES}</>}
      notes={<><MapNotes countries={countries} strays={strays} />{notes}</>}
      table={{
        columns: [{ label: "Country" }, { label: "Membership" }],
        rows: sorted.map(({ iso3, name, href }) => {
          const note = members.get(iso3)?.note;
          const state = words[stateOf(iso3)];
          return { id: iso3, cells: [href ? <a key="name" href={href}>{name}</a> : name, note ? `${state}. ${note}` : state] };
        }),
      }}
    >
      <MapExplorer
        label={title}
        places={sorted.map(({ iso3, name, href }) => {
          const note = members.get(iso3)?.note;
          return { iso3, name, href, group: stateOf(iso3), rows: [{ label: "Status", value: words[stateOf(iso3)] }], note };
        })}
        entries={entries}
        totalLabel={scopeLabel}
        defaultView={defaultView}
        selected={selected}
        onSelect={setSelected}
      />
    </ChartFigure>
  );
}
