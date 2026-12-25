import type { VDemRowKey } from "@/lib/peer-grouping/lens-metadata";

/**
 * What each of V-Dem's four classes means, in one line, for every place that
 * shows one: the maps, the source card, the country page, and the glossary.
 *
 * In our words, after Table 1 and pages 6 to 8 of the paper that defines the
 * classes: Anna Lührmann, Marcus Tannenberg, and Staffan I. Lindberg, "Regimes
 * of the World (RoW)", V-Dem Working Paper 2017:47, published in Politics and
 * Governance 6(1), 2018. Read on December 25, 2026.
 */
export const REGIME_DEFINITIONS: Readonly<Record<VDemRowKey, string>> = {
  "Liberal Democracy": "Elections are free and fair, and the law, the courts, and the legislature also protect individual rights and hold the executive in check.",
  "Electoral Democracy": "Elections are free and fair, with several parties and the basic freedoms they need. Protection of rights or checks on the executive fall short.",
  "Electoral Autocracy": "The chief executive is elected against some competition, but elections are not free and fair, or the basic freedoms they need are missing.",
  "Closed Autocracy": "The chief executive is not chosen in elections with several parties.",
};

export const REGIME_PAPER = {
  name: "Lührmann, Tannenberg, and Lindberg, Regimes of the World (V-Dem)",
  url: "https://www.v-dem.net/media/publications/v-dem_working_paper_2017_47.pdf",
} as const;

export const regimeDefinition = (value: string | null | undefined): string | null => REGIME_DEFINITIONS[value as VDemRowKey] ?? null;

/** The entry of a class in the glossary: "liberal-democracy". */
export const regimeAnchor = (value: VDemRowKey): string => value.toLowerCase().replace(" ", "-");

/**
 * States V-Dem classes and Civica holds no class for. V-Dem codes Sudan every
 * year. Why the import from the Quality of Government cross-section of January
 * 2026 brought nothing for it is not known: that file could not be opened. Remove a name here
 * when its class arrives; until then nobody should read the gap as V-Dem's.
 */
const MISSING_FROM_RECORD: Readonly<Record<string, string>> = { SDN: "Sudan" };

export const missingFromRecord = (iso3: string | null): boolean => iso3 !== null && iso3 in MISSING_FROM_RECORD;
/** Said wherever a map leaves such a state without a class. */
export const MISSING_CLASSES_NOTE = `V-Dem classes ${Object.values(MISSING_FROM_RECORD).join(" and ")} too, but the class is missing from Civica’s record.`;
