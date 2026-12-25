import { joinWords } from "@/lib/charts/words";
import { byName, type MapCountry } from "./WorldMap";

/** What every map owes its reader about how it was drawn. */
export function MapNotes({ countries, strays = 0 }: { countries: readonly MapCountry[]; /** Entries with no shape to colour. */ strays?: number }) {
  const apart = countries.filter(({ uncounted }) => uncounted).sort(byName).map(({ name }) => name);
  return (
    <p>
      States too small to see are drawn as dots, moved apart where they would overlap.
      {apart.length > 0 && apart.length <= 5 ? ` ${joinWords(apart)} ${apart.length === 1 ? "is" : "are"} drawn but not counted.` : null}
      {apart.length > 5 ? ` ${apart.length} territories and disputed areas are drawn but not counted; the reading of each says so.` : null}
      {strays > 0 ? ` ${strays} ${strays === 1 ? "entry is" : "entries are"} not on the map.` : null}
    </p>
  );
}

export const BOUNDARIES = "Boundaries: Natural Earth, public domain. They are not a position on any dispute.";
