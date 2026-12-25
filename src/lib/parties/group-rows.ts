/**
 * Rows that count seats but name no party: independents, everybody else, seats
 * filled by appointment. Whole names, as IPU Parline and Wikidata write them,
 * because "Independence Party" and "Alliance Party" are parties.
 */
const GROUP_ROWS: ReadonlySet<string> = new Set([
  "independents",
  "independent (nz)",
  "non-affiliated",
  "non-party",
  "crossbench",
  "the speaker",
  "others",
  "others (div)",
  "divers",
  "other parties of the right (dvd)",
  "other left wing parties (dvg)",
  "other parties of the centre",
  "regionalist (reg)",
  "united front parties",
  "party-list representatives",
  "representatives of ethnic minorities",
  "seats reserved for minority groups",
  "twas",
  "appointed members",
  "elected members",
  "cdu/csu-led states",
  "spd-led states",
]);

export const isGroupRow = (partyName: string): boolean => GROUP_ROWS.has(partyName.trim().toLowerCase());
