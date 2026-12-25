import type { MapCountry } from "@/components/charts/world";
import directory from "./directory.generated.json";
import { readerName } from "./reader-names";

/** Every place with a code, for a world map. Only sovereign states enter its counts. */
export const MAP_COUNTRIES: readonly MapCountry[] = directory.rows.flatMap(({ slug, name, iso3, statusType }) =>
  iso3 ? [{ iso3, name: readerName(slug, name), href: `/country/${slug}`, uncounted: statusType !== "sovereign_state" }] : [],
);
