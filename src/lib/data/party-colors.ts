import PARTY_COLOR_REGISTRY from "./party-color-registry.json";

// Party brand hues are sourced display metadata, not Civica UI tokens. Keeping
// the registered palette in JSON makes that data boundary explicit while all
// component and page styling remains token-based.
const PARTIES_BY_COUNTRY: Record<
  string,
  Record<string, string>
> = PARTY_COLOR_REGISTRY.partiesByCountry;
const NAMED_COLORS: Record<string, string> = PARTY_COLOR_REGISTRY.namedColors;

/** The design system's party slots, for a party whose source gives no colour. */
export const UNASSIGNED_PARTY_COLORS = Array.from({ length: 8 }, (_, i) => `var(--party-${i + 1})`);

export interface PartyColorInput {
  /** Colour recorded on this exact party row by its source. */
  recordedColor: string | null | undefined;
  partyName: string | null | undefined;
  /** ISO 3166-1 alpha-2 code of the party's own country. */
  countryIso2: string | null | undefined;
  /** Position in the list, used only to pick the slot. */
  index: number;
}

/**
 * Names a party can be registered under: the full label, the label without its
 * trailing abbreviation, and the abbreviation, e.g. "Social Democratic Party
 * (SPD)" → "social democratic party (spd)", "social democratic party", "spd".
 */
function registeredNameCandidates(partyName: string): string[] {
  const full = partyName.toLocaleLowerCase("en").trim();
  const labelled = /^(.*?)\s*\(([^()]+)\)$/.exec(full);
  return labelled ? [full, labelled[1], labelled[2].trim()] : [full];
}

/**
 * A party gets a hue only when that hue belongs to it: recorded on its own row,
 * or registered for that exact name in that country. "Labour Party" in Mexico
 * is not the UK's, and similar names never share a colour. Everything else gets
 * a slot of the design system, which names no brand.
 */
export function resolvePartyColor({
  recordedColor,
  partyName,
  countryIso2,
  index,
}: PartyColorInput): string {
  if (recordedColor) {
    if (/^(#|oklch|rgb)/.test(recordedColor)) return recordedColor;
    const named = NAMED_COLORS[recordedColor.toLowerCase()];
    if (named) return named;
  }

  const registered = countryIso2
    ? PARTIES_BY_COUNTRY[countryIso2.toUpperCase()]
    : undefined;
  if (registered && partyName) {
    for (const name of registeredNameCandidates(partyName)) {
      if (registered[name]) return registered[name];
    }
  }

  return UNASSIGNED_PARTY_COLORS[index % UNASSIGNED_PARTY_COLORS.length];
}
