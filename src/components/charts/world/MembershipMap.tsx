import { CHART_AMOUNT } from "@/lib/charts/palette";
import { ChartFigure, type FigureText } from "../ChartFigure";
import type { WorldView } from "./layout";
import { MapExplorer } from "./MapExplorer";
import { MapCaveats, MapDrawingNote } from "./MapNotes";
import { byName, countryCell, type MapCountry } from "./WorldMap";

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

export interface MembershipMapProps extends Omit<FigureText, "description"> {
  description?: FigureText["description"];
  countries: readonly MapCountry[];
  scopeLabel: string;
  roster: Roster;
  /** What the roster lists, where that is more than members: "members and observers". */
  noun?: "members" | "members and observers";
  defaultView?: WorldView;
}

const WORDING = {
  members: { complete: { member: "Member", absent: "Not a member" }, partial: { member: "Listed member", absent: "Unknown" } },
  "members and observers": {
    complete: { member: "Member or observer", absent: "Neither" },
    partial: { member: "Listed member or observer", absent: "Unknown" },
  },
} as const;

/** Who belongs to an organization, as far as the roster on record can say. */
export function MembershipMap({ description, source, notes, about, countries, scopeLabel, roster, noun = "members", defaultView, ...text }: MembershipMapProps) {
  const words = WORDING[noun][roster.coverage];
  const partial = roster.coverage === "partial";
  const members = new Map(roster.members.map((member) => [member.iso3, member]));
  const sorted = [...countries].sort(byName);
  const counted = sorted.filter(({ uncounted }) => !uncounted);
  const held = counted.filter(({ iso3 }) => members.has(iso3)).length;
  const stateOf = (iso3: string) => (members.has(iso3) ? "member" : "absent");
  const strays = roster.members.filter(({ iso3 }) => !countries.some((country) => country.iso3 === iso3)).length;
  return (
    <ChartFigure
      {...text}
      description={
        <>
          {partial ? (
            <p className="world-coverage">
              {roster.publishedCount === undefined
                ? `The list is partial: ${roster.members.length} ${noun}.`
                : `The list is partial: ${roster.members.length} of ${roster.publishedCount} ${noun}.`}{" "}
              A hatched country may be a member too.
            </p>
          ) : null}
          {description}
        </>
      }
      source={source}
      notes={countries.some(({ uncounted }) => uncounted) || strays > 0 || notes ? <><MapCaveats countries={countries} strays={strays} />{notes}</> : undefined}
      about={
        <>
          {about}
          <MapDrawingNote />
        </>
      }
      table={{
        columns: [{ label: "Country" }, { label: "Membership" }],
        rows: sorted.map((country) => {
          const note = members.get(country.iso3)?.note;
          const state = words[stateOf(country.iso3)];
          return { id: country.iso3, cells: [countryCell(country), note ? `${state}. ${note}` : state] };
        }),
      }}
    >
      <MapExplorer
        label={text.title}
        places={sorted.map(({ iso3, name, href }) => ({
          iso3,
          name,
          href,
          rows: [{ label: "Status", value: words[stateOf(iso3)] }],
          // Left out, rather than sent as nothing, for most of the world.
          ...(members.get(iso3)?.note ? { note: members.get(iso3)?.note } : {}),
        }))}
        layers={[
          {
            id: "membership",
            entries: [
              { id: "member", label: words.member, fill: CHART_AMOUNT, count: held },
              { id: "absent", label: words.absent, fill: partial ? "hatch" : "land", count: counted.length - held },
            ],
            groups: Object.fromEntries(sorted.map(({ iso3 }) => [iso3, stateOf(iso3)])),
          },
        ]}
        totalLabel={scopeLabel}
        defaultView={defaultView}
      />
    </ChartFigure>
  );
}
