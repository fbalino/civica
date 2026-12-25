import type { MapCountry } from "./WorldMap";

const listed = (names: readonly string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(names);

/** What every map owes its reader about how it was drawn. */
export function MapNotes({ countries, strays = 0 }: { countries: readonly MapCountry[]; /** Entries with no shape to colour. */ strays?: number }) {
  const apart = countries.filter(({ uncounted }) => uncounted).map(({ name }) => name).sort();
  return (
    <p>
      States too small to see are drawn as dots, moved apart where they would overlap.
      {apart.length > 0 ? ` ${listed(apart)} ${apart.length === 1 ? "is" : "are"} drawn but not counted.` : null}
      {strays > 0 ? ` ${strays} ${strays === 1 ? "entry is" : "entries are"} not on the map.` : null}
    </p>
  );
}

export const BOUNDARIES = "Boundaries: Natural Earth, public domain. They are not a position on any dispute.";
