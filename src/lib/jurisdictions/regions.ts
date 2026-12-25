/** The five regions a reader chooses from. The stored continent is finer. */
export const REGIONS = ["Africa", "Americas", "Asia", "Europe", "Oceania"] as const;
export type Region = (typeof REGIONS)[number];

const REGION_OF_CONTINENT: Readonly<Record<string, Region>> = {
  Africa: "Africa",
  "North America": "Americas",
  "Central America": "Americas",
  "South America": "Americas",
  Asia: "Asia",
  Europe: "Europe",
  Oceania: "Oceania",
  // The few territories of the far south stand with Oceania.
  Antarctica: "Oceania",
};

/** The region of a stored continent. Null when the record names none, or one that is not a continent. */
export const regionOf = (continent: string | null | undefined): Region | null => REGION_OF_CONTINENT[continent ?? ""] ?? null;
