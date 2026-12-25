/**
 * The parts of a country's first page, in order. Every country has them all, at
 * the same addresses: a place without a legislature says so there. The ids
 * avoid those of the Almanac's subjects, which older links point to.
 */
export const COUNTRY_SECTIONS = [
  { id: "power", label: "Government" },
  { id: "legislature", label: "Legislature" },
  { id: "elections", label: "Elections" },
  { id: "evidence", label: "Evidence" },
  { id: "history", label: "History" },
  { id: "differ", label: "Where sources differ" },
  { id: "factbook", label: "Almanac" },
  { id: "sources", label: "Sources" },
] as const;
