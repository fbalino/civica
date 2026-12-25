/**
 * The one place where the resolver's codes become words for readers.
 *
 * The resolver stores codes and audit sentences. Those stay as they are, in
 * the database, the API, and the exports. Everything a reader sees about why a
 * value was chosen comes from the maps below, and `reader-language.test.ts`
 * fails when a code has no words. Nothing here decides anything.
 */
import type { AtlasChangeKind, AtlasCorrectionStatus } from "@/lib/atlas/change-history";
import type { SourceRelationship } from "./source-independence";
import type { DecisionReason, DecisionTraceCode, FactRowStatus } from "./types";

/* ── Publishers ─────────────────────────────────────────────────────── */

export interface PublisherWords {
  /** In a list and beside a figure. */
  name: string;
  /** Inside a sentence. */
  said: string;
  /** A page a person can read, for records that point at a data file or at nothing. */
  page?: string;
}

const PUBLISHERS: Record<string, PublisherWords> = {
  // The agency closed the Factbook in 2026; its pages live on in this archive.
  cia_factbook: { name: "CIA World Factbook", said: "the Factbook", page: "https://github.com/factbook/factbook.json" },
  wikidata: { name: "Wikidata", said: "Wikidata", page: "https://www.wikidata.org/" },
  world_bank: { name: "World Bank", said: "the World Bank", page: "https://data.worldbank.org/" },
  imf_weo: { name: "IMF", said: "the IMF", page: "https://www.imf.org/external/datamapper/datasets/WEO" },
  un_data: { name: "United Nations", said: "the UN", page: "https://population.un.org/wpp/" },
  unesco_uis: { name: "UNESCO", said: "UNESCO", page: "https://databrowser.uis.unesco.org/" },
  who_gho: { name: "WHO", said: "the WHO", page: "https://www.who.int/data/gho" },
  oecd_stat: { name: "OECD", said: "the OECD", page: "https://data-explorer.oecd.org/" },
  fao_faostat: { name: "FAO", said: "the FAO", page: "https://www.fao.org/faostat/" },
  iea_data: { name: "International Energy Agency", said: "the International Energy Agency" },
  ilo_ilostat: { name: "ILO", said: "the ILO", page: "https://ilostat.ilo.org/" },
  eurostat: { name: "Eurostat", said: "Eurostat", page: "https://ec.europa.eu/eurostat/data/database" },
  wto_stats: { name: "WTO", said: "the WTO", page: "https://stats.wto.org/" },
  vdem: { name: "V-Dem", said: "V-Dem", page: "https://www.v-dem.net/" },
  undp_hdi: { name: "UNDP", said: "UNDP", page: "https://hdr.undp.org/data-center" },
  us_census: { name: "US Census Bureau", said: "the US Census Bureau", page: "https://data.census.gov/" },
  ons_uk: { name: "ONS", said: "the ONS" },
  insee_fr: { name: "INSEE", said: "INSEE", page: "https://www.insee.fr/en/statistiques" },
  destatis_de: { name: "Destatis", said: "Destatis" },
  statcan_ca: { name: "Statistics Canada", said: "Statistics Canada" },
  ibge_br: { name: "IBGE", said: "IBGE" },
  stats_sa: { name: "Statistics South Africa", said: "Statistics South Africa" },
  nbs_nigeria: { name: "NBS Nigeria", said: "NBS Nigeria" },
};

export const PUBLISHER_IDS: readonly string[] = Object.keys(PUBLISHERS);

/** An unknown publisher keeps the name the caller has for it, never its id. */
export function publisherWords(sourceId: string, otherwise = "Another publisher"): PublisherWords {
  return PUBLISHERS[sourceId] ?? { name: otherwise, said: otherwise };
}

/**
 * What each producing family makes, for records that repeat it. A family that
 * is a publisher's own takes that publisher's name instead.
 */
const FAMILIES: Record<string, string> = {
  un_wpp: "the UN’s population figures",
  un_health_demography: "the UN’s life expectancy figures",
  un_child_mortality_interagency: "the UN’s child mortality figures",
  un_statistics_division: "the UN’s own statistics",
  itu: "the ITU’s figures",
  sipri: "SIPRI’s figures",
};

export function familyWords(familyId: string): string | null {
  if (FAMILIES[familyId]) return FAMILIES[familyId];
  if (familyId.startsWith("nso:")) return "the national statistics office’s figures";
  const publisher = PUBLISHERS[familyId];
  return publisher ? `${possessive(publisher.said)} figures` : null;
}

/** Of a World Bank figure that is not the UN's, though most of that series are. It is nobody's second copy, in words or in a drawing. */
export const FROM_ANOTHER_PRODUCER = "From another producer, not the UN’s figure";

/** Where a figure comes from, when the record itself has no more to say. */
export const RELATIONSHIPS: Record<SourceRelationship, string> = {
  originator: "The publisher’s own",
  republisher: "Repeats another producer",
  compilation: "Compilation, origin not named",
  unverified: "Origin not checked",
};

/* ── Why this value ─────────────────────────────────────────────────── */

/**
 * The rule that decided, told apart more finely than the stored reason, which
 * uses `fresher_winner` and `incumbent_held` for several of these.
 */
export type ChoiceCode =
  | "only"
  | "newest"
  | "publisher_order"
  | "alphabetical"
  | "comparable_growth"
  | "held_back"
  | "forecast"
  | "agreement"
  | "factbook_fixed"
  | "factbook_text"
  | "other_record"
  | "legacy"
  | "none";

/** The choices each stored reason can stand for. */
export const CHOICES_BY_REASON: Record<DecisionReason, readonly ChoiceCode[]> = {
  single_source: ["only", "forecast", "other_record"],
  fresher_winner: ["newest", "publisher_order", "alphabetical", "comparable_growth", "held_back", "forecast", "other_record"],
  incumbent_held: ["newest", "publisher_order", "alphabetical", "comparable_growth", "held_back", "forecast"],
  agreement: ["agreement"],
  cia_default_group_a: ["factbook_fixed"],
  cia_default_group_c: ["factbook_text"],
  canonical_only_legacy: ["legacy"],
  no_active_rows: ["none"],
};

/** The rule itself, as the fourth step states it. */
export const CHOICE_RULES: Record<ChoiceCode, string> = {
  only: "Only one record was left, so no rule was needed.",
  newest: "The newest measurement goes first.",
  publisher_order:
    "On equal dates the national statistics office goes first, then the organisation that publishes the figure first, then those that repeat it, then compilations.",
  alphabetical: "Equal dates and equal rank, so the alphabetical order of the source records decides.",
  comparable_growth: "Growth is compared year on year. Another way of measuring it goes first only when it is more than a year newer.",
  held_back: "A newer record did not pass the checks, so an earlier one is shown.",
  forecast: "No measurement was left, so a forecast stands in and says so.",
  agreement: "The records agree within the margin set for this fact, so the wording already in place stays.",
  factbook_fixed: "For names, areas, and other fixed facts the Factbook stays until a reviewer signs off a change.",
  factbook_text: "For descriptions the Factbook’s wording stays, and a disagreement can be reviewed.",
  other_record: "The Factbook has no record of this, so another one is shown.",
  legacy: "This older release kept the value it showed but not the other records, so the choice cannot be replayed.",
  none: "No record passed, so nothing is shown.",
};

export const STEP_TITLES: Record<DecisionTraceCode, string> = {
  row_eligibility: "Which records count",
  measurement_partition: "Measured or forecast",
  source_lineage: "Who made the figure",
  precedence_rule: "Which rule decided",
  guard_result: "Checks on the value",
  canonical_selection: "What is shown",
};

/** The six steps for any fact, for a reader who comes from one figure and wants the rule. Their order is the resolver's. */
export const STEPS_IN_BRIEF: readonly { code: DecisionTraceCode; title: string; sentence: string }[] = (
  [
    ["row_eligibility", "Records without a value, and records that failed a check or that a reviewer set aside, are kept but not used."],
    ["measurement_partition", "Measurements go before forecasts, and a forecast is shown only where no measurement is held. A figure for this year or an earlier one counts as measured, even where its producer calls it a projection. The card then says that it does."],
    ["source_lineage", "A publisher that repeats another is joined to it, so it never counts as a second opinion."],
    ["precedence_rule", `${CHOICE_RULES.newest} ${CHOICE_RULES.publisher_order} ${CHOICE_RULES.factbook_fixed}`],
    ["guard_result", "A newer figure that is impossibly far from the earlier one waits for a reviewer. One that names no source Civica accepts is not chosen."],
    ["canonical_selection", "One figure, with its publisher and its year. The others stay beside it."],
  ] as const
).map(([code, sentence]) => ({ code, title: STEP_TITLES[code], sentence }));

/** What the check on the value found. An outcome nobody mapped is never shown as a pass. */
export const GUARD_OUTCOMES: Record<string, string> = {
  guards_passed: "It passed the checks on range, error, and reference.",
  challenger_rejected: "Another record failed a check and is waiting for review.",
};

/* ── Records that are not used ──────────────────────────────────────── */

export const UNUSED_RECORDS: Record<Exclude<FactRowStatus, "active">, string> = {
  rejected: "It failed a check on the value",
  superseded: "Replaced by a newer record from the same publisher",
  demoted: "A reviewer chose another record",
};

/** The same as a state, for a change from one to another. */
export const RECORD_USE: Record<FactRowStatus, string> = {
  active: "in use",
  rejected: "not used, it failed a check",
  superseded: "not used, replaced by a newer record",
  demoted: "not used, a reviewer chose another",
};

const RANGE = /^plausibility_envelope:[a-z0-9_]+:[-\d.e+]+:\[([-\d.]*),([-\d.]*)\]/i;

/**
 * Why a record is kept but not used. Stored reasons are free text written for
 * reviewers, so only the forms known here are read; the rest get the plain
 * sentence for their status.
 */
export function unusedRecordWords(status: FactRowStatus, storedReason: string | null, format: (value: number) => string): string {
  if (status === "active") return "The publisher gives no value";
  const range = status === "rejected" ? storedReason?.match(RANGE) : null;
  if (!range) return UNUSED_RECORDS[status];
  const [low, high] = [range[1], range[2]].map((end) => (end === "" ? null : format(Number(end)).replace(/\.0+(?!\d)/, "")));
  if (low !== null && high !== null) return `Outside the range this fact can take, ${low} to ${high}`;
  return "Outside the range this fact can take";
}

/* ── Grammar ────────────────────────────────────────────────────────── */

export const capital = (text: string) => text.replace(/^\p{Ll}/u, (first) => first.toUpperCase());
export const possessive = (name: string) => `${name}${name.endsWith("s") ? "’" : "’s"}`;
export const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/* ── Editions ───────────────────────────────────────────────────────── */

const EDITIONS: readonly (readonly [RegExp, string])[] = [
  [/^CIA Factbook 2026-01-frozen$/, "archived edition of January 2026"],
  [/^UN WPP (\d{4}) Revision$/, "World Population Prospects, $1 revision"],
  [/^IMF WEO (\d{4}) (\w+)$/, "World Economic Outlook, $2 $1"],
  [/^UNDP HDR (\d{4})$/, "Human Development Report $1"],
  [/^UIS (\w+ \d{4}) Data Release$/, "release of $1"],
  [/^ILO ILOEST Nov\. (\d{4})$/, "modelled estimates, November $1"],
  [/^ILO /, ""],
  [/^WB Country Classifications FY(\d{4})$/, "income groups for fiscal year $1"],
  [/^US Census ACS 1-Year (\d{4})$/, "American Community Survey $1"],
  [/^V-Dem v(\d+) \(via QoG CS Jan26\)$/, "version $1, through the QoG dataset of January 2026"],
];

/** The publisher's edition as a reader would name it. */
export function editionWords(label: string | null): string | null {
  if (!label) return null;
  const known = EDITIONS.find(([pattern]) => pattern.test(label));
  return known ? label.replace(known[0], known[1]) : label;
}

/* ── Published changes to a record ──────────────────────────────────── */

export const CHANGE_KINDS: Record<AtlasChangeKind, string> = {
  routine_refresh: "Routine update",
  substantive_revision: "Revision by the publisher",
  correction: "Correction",
  retraction: "Withdrawn",
  methodology_change: "Change of method",
};

export const CORRECTION_STATUSES: Record<AtlasCorrectionStatus, string> = {
  open: "report open",
  in_review: "report under review",
  resolved_corrected: "report confirmed and corrected",
  resolved_no_change: "report closed without a change",
  rejected: "report not accepted",
};

/** The public fields of a fact's history. */
export const CHANGED_FIELDS: Record<string, string> = {
  fact_value: "Value",
  fact_value_numeric: "Number",
  fact_unit: "Unit",
  fact_year: "Year",
  value_json: "Details of the value",
  value_status: "Whether there is a value",
  value_status_reason: "Why there is no value",
  as_of: "Date",
  source_id: "Publisher",
  source_url: "Link",
  upstream_vintage_label: "Edition",
  // Never printed: see `describeChanges`.
  methodology_version: "Label of the import",
  status: "Use of the record",
  status_reason: "Reason for its use",
};

/**
 * Why a record changed. An importer's own note becomes a sentence; a reason a
 * person wrote is printed as written, without its full stop.
 */
export function changeReason(stored: string): string {
  const importer = /^(\w+) country-fact source refresh$/.exec(stored)?.[1];
  if (importer) return `Read again from ${publisherWords(importer, "its publisher").said}`;
  return stored.trim().replace(/\.$/, "");
}
