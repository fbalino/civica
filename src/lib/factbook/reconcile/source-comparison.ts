/**
 * What readers are told about one fact's sources: which records stand beside
 * the value, how far apart they are, and why this one is shown.
 *
 * It reads a finished `ResolverOutput` and never picks a value. To say which
 * rule decided it has to know the resolver's order of dates and publishers;
 * `source-comparison.test.ts` runs the resolver itself over every pair of
 * registered publishers and fails when the two orders disagree.
 */
import { regimeDefinition } from "@/lib/country/regime-definitions";
import { regimeYear, regimeYearWords } from "@/lib/atlas/layer-edition";
import { growthMethodologyLabel, isAnnualYoy } from "@/lib/data/growth-methodology";
import { parseDataValueStatus } from "@/lib/data/value-state";
import type { FactSourceComparison, FactSourcePanelRow } from "@/lib/api/contract/fact-source-panel";
import { niceTicks } from "@/lib/charts/scales";
import { joinWords } from "@/lib/charts/words";
import { formatPublicDate } from "@/lib/i18n/presentation";
import { capital } from "@/lib/text/case";
import { plural } from "@/lib/text/plural";
import { axisLabels, factFormat, factNumber, factTitle } from "./fact-format";
import { isNsoForJurisdiction } from "./nso-overrides";
import { projectionWords, publisherProjection, repeatsProspects, type PublisherProjection } from "./publisher-projections";
import { storedPublisherDate } from "./publisher-date";
import { statedPublisherVintage } from "./publisher-vintage";
import {
  CHOICE_RULES,
  editionWords,
  familyWords,
  FROM_ANOTHER_PRODUCER,
  GUARD_OUTCOMES,
  possessive,
  publisherWords,
  RELATIONSHIPS,
  STEP_TITLES,
  unusedRecordWords,
  type ChoiceCode,
} from "./reader-language";
import { isPriceBasis, seriesBasis } from "./series-basis";
import { resolveSourceLineage, type SourceLineage } from "./source-independence";
import type { FactRow, ResolverOutput } from "./types";

/** One record, with everything the wording needs worked out once. */
interface SourceRecord {
  row: FactRow;
  role: FactSourcePanelRow["role"];
  lineage: SourceLineage;
  /** The year the publisher prints, which is the year readers compare. */
  year: number | null;
  when: string;
  /** What the figure counts: growth over which span, whose dollars, which ages. */
  basis: string | null;
  number: number | null;
  /** Stored as a measurement, and a projection by its producer's own account. */
  projection: PublisherProjection | null;
  /** For the World Bank: whether this figure is the UN's. Null where nothing held says so, and for other publishers. */
  repeats: boolean | null;
}

/** What a panel row gains for readers. The stored fields beside it are untouched. */
export type ReaderRow = Pick<
  FactSourcePanelRow,
  "sourceId" | "publisher" | "role" | "display" | "number" | "year" | "when" | "basis" | "projection" | "remark" | "pageUrl" | "fileUrl" | "edition"
>;

const DATA_FILE = /\.(csv|gz|zip|xlsx?|json)(\.\w+)?$|[?&]format=json|\/sdmx\/|^https:\/\/api\./i;
const CIA = "cia_factbook";
const NO_YEAR = "no year given";

/* ── Reading a record ───────────────────────────────────────────────── */

function printedDate(row: FactRow): { year: number | null; when: string } {
  // The stored date of a V-Dem class is a constant of its importer. The edition says which year the classes describe.
  if (row.factKey === "vdem_row") return { year: regimeYear(row), when: regimeYearWords(row) };
  const stored = storedPublisherDate(row.valueJson);
  if (stored?.year) {
    const month = stored.month === null ? null : `${stored.year}-${String(stored.month).padStart(2, "0")}-01`;
    return { year: stored.year, when: month ? formatPublicDate(month, "month") : String(stored.year) };
  }
  const date = row.asOf?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (date) {
    // Yearly series are stored as the first or the last day of their year.
    const yearly = date[0].endsWith("-01-01") || date[0].endsWith("-12-31");
    return { year: Number(date[1]), when: yearly ? date[1] : formatPublicDate(date[0], "month") };
  }
  return row.factYear === null ? { year: null, when: NO_YEAR } : { year: row.factYear, when: String(row.factYear) };
}

function roleOf(row: FactRow, canonicalId: string | null): SourceRecord["role"] {
  if (row.id === canonicalId) return "shown";
  const status = parseDataValueStatus(row.valueStatus);
  if (row.status !== "active" || (status !== "observed" && status !== "disputed")) return "not_used";
  return row.valueType === "projected" ? "forecast" : "measurement";
}

/** "3,449,444 (2025 est.)" without the year, which every record states beside it. */
function displayValue({ row, number }: SourceRecord, factKey: string): string {
  if (number !== null) return factFormat(factKey).value(number);
  return row.factValue?.replace(/\s*\((?:\d{4}\s*)?(?:est\.)?\)\s*$/, "").trim() || "No value";
}

const ROLE_ORDER = { shown: 0, measurement: 1, forecast: 2, not_used: 4 } as const;
const isCompilation = (record: SourceRecord) => record.lineage.relationship === "compilation" || record.lineage.relationship === "unverified";
/** Producers and forecasts first, then compilations, then what is not used. */
const place = (record: SourceRecord) => (record.role === "measurement" && isCompilation(record) ? 3 : ROLE_ORDER[record.role]);

function readRecords(output: ResolverOutput, factKey: string, iso3: string | null): SourceRecord[] {
  return output.all
    .map((row) => ({
      row,
      role: roleOf(row, output.canonical?.id ?? null),
      lineage: resolveSourceLineage({ sourceId: row.sourceId, factKey, jurisdictionIso3: iso3 }),
      ...printedDate(row),
      basis: (row.growthMethodology ? growthMethodologyLabel(row.growthMethodology) : null) ?? seriesBasis(factKey, row.sourceId, row.sourceUrl),
      number: factNumber({ ...row, factKey }),
      projection: publisherProjection({ ...row, factKey }, output.all, iso3),
      repeats: repeatsProspects({ ...row, factKey }, output.all, iso3),
    }))
    .sort((a, b) => place(a) - place(b) || (b.year ?? 0) - (a.year ?? 0) || a.row.sourceId.localeCompare(b.row.sourceId));
}

/* ── How far apart ──────────────────────────────────────────────────── */

function measureSpread(records: readonly SourceRecord[], factKey: string): FactSourceComparison["spread"] {
  const shown = records.find((record) => record.role === "shown");
  const others = records.filter((record) => record.role === "measurement");
  const none = { amount: null, share: null, year: null, count: 0 };
  if (!shown || shown.row.valueType === "projected" || others.length === 0) return { kind: "alone", ...none };
  if (shown.number === null) return { kind: "words", ...none };
  const sameBasis = others.filter((record) => record.basis === shown.basis && record.number !== null);
  if (sameBasis.length === 0) return { kind: "basis", ...none };
  const comparable = sameBasis.filter((record) => record.year !== null && record.year === shown.year);
  if (comparable.length === 0) return { kind: "years", ...none };

  const format = factFormat(factKey);
  const values = [shown, ...comparable].map((record) => format.round(record.number!));
  const gap = Math.max(...values) - Math.min(...values);
  const share = shown.number === 0 ? null : gap / Math.abs(shown.number);
  const found = { year: shown.year, count: values.length };
  const percent = share === null ? null : share * 100;
  // Rounding decides: a gap that prints as zero is not a difference.
  const printed =
    format.gap === "share" && percent !== null
      ? `${percent < 0.05 ? "0" : percent.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
      : format.value(format.round(gap)).replace(/%$/, "");
  if (!/[1-9]/.test(printed)) return { kind: "same", ...none, ...found };
  return { kind: "apart", amount: format.gap === "share" ? printed : `${printed}${format.gapUnit}`, share, ...found };
}

const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (count: number) => WORDS[count] ?? String(count);

/**
 * What the compared figures all come from, when one producer stands behind every
 * one of them. Its republishers are no second opinion (APR-D158), and the words
 * must not let them pass for one.
 */
function commonOrigin(records: readonly SourceRecord[], { kind, year }: FactSourceComparison["spread"]): string | null {
  if (kind !== "apart" && kind !== "same") return null;
  const compared = records.filter((record) => (record.role === "shown" || record.role === "measurement") && record.year === year && record.number !== null);
  const families = new Set(compared.map(({ lineage }) => lineage.familyId));
  return families.size === 1 && !compared.some((record) => isCompilation(record) || record.repeats === false) ? familyWords(compared[0].lineage.familyId) : null;
}

/** Whether every figure compared is the same number, before any rounding. */
function areIdentical(records: readonly SourceRecord[], year: number | null): boolean {
  const compared = records.filter((record) => (record.role === "shown" || record.role === "measurement") && record.year === year && record.number !== null);
  return new Set(compared.map(({ number }) => number)).size === 1;
}

/** What the records show together: a heading, and a few words beside a value. */
function describeSpread(
  { kind, amount, count, year }: FactSourceComparison["spread"],
  sources: number,
  forecasts: number,
  origin: string | null,
  /** Not only equal once rounded: the very same number. */
  identical: boolean,
  /** What the figure shown is, in a word: a measurement, or what its producer calls it. */
  kindOfShown: string,
): { finding: string; summary: string } {
  const held = plural(sources, "source");
  if (origin) {
    const which = count === 2 ? "Both" : `All ${inWords(count)}`;
    return {
      finding: `${which} figures for ${year} are ${origin}${kind === "apart" ? `, printed ${amount} apart` : ", so they are one source, not several"}`,
      summary: `${held}, ${which.toLowerCase()} ${year} figures from one producer`,
    };
  }
  switch (kind) {
    case "apart":
      return { finding: `The ${inWords(count)} figures printed for ${year} are ${amount} apart`, summary: `${held}, ${amount} apart in ${year}` };
    case "same":
      return { finding: `The ${inWords(count)} figures printed for ${year} are ${identical ? "identical" : "the same after rounding"}`, summary: `${held}, the same in ${year}` };
    case "years":
      return { finding: "The figures are for different years, so no gap is given", summary: `${held}, different years` };
    case "basis":
      return { finding: "The figures do not measure the same thing, so no gap is given", summary: `${held}, different measures` };
    case "words":
      return { finding: `${capital(inWords(sources))} sources describe this in words`, summary: held };
    case "alone":
      if (sources === 0) return { finding: "No record is used", summary: "No source" };
      if (forecasts === 0) return { finding: "One source holds this", summary: held };
      if (forecasts === sources) return { finding: "Only forecasts are held", summary: plural(forecasts, "forecast") };
      return { finding: `One ${kindOfShown} and ${plural(forecasts, "forecast").replace(/^1 /, "one ")}`, summary: `1 ${kindOfShown}, ${plural(forecasts, "forecast")}` };
  }
}

/** Ticks for the records that share a basis with the one shown. Prices of another year never share its scale. */
function sharedTicks(records: readonly SourceRecord[], factKey: string): FactSourceComparison["ticks"] {
  const shown = records.find((record) => record.role === "shown");
  const { round } = factFormat(factKey);
  const values = records
    .filter((record) => record.role !== "not_used" && record.number !== null && record.basis === shown?.basis)
    .map((record) => record.number!);
  if (shown?.number == null || new Set(values.map(round)).size < 2) return null;
  // The fewest round numbers that show a distance: two of them.
  const ticks = [2, 3, 4, 6, 8].map((count) => niceTicks(Math.min(...values), Math.max(...values), count)).find((found) => found.length > 1) ?? [];
  const labels = axisLabels(factKey, ticks);
  return ticks.map((value, i) => ({ value, label: labels[i] }));
}

/* ── Why this one ───────────────────────────────────────────────────── */

/** When the data is from: the resolver's own ladder, in resolver.ts `freshness`. */
export function dataDate(row: FactRow): number {
  if (row.dataVintageYear !== null) return Date.UTC(row.dataVintageYear, 0, 1);
  if (row.asOf) return Date.parse(row.asOf);
  if (row.factYear !== null) return Date.UTC(row.factYear, 0, 1);
  return Date.parse(row.retrievedAt);
}

/** Who goes first on equal dates: resolver.ts `sourcePrecedenceRank`. */
export function publisherRank(sourceId: string, factKey: string, iso3: string | null): number {
  if (isNsoForJurisdiction(sourceId, iso3)) return 0;
  if (sourceId === CIA) return 5;
  if (sourceId === "wikidata") return 4;
  if (sourceId === "un_data") return 1;
  const { relationship } = resolveSourceLineage({ sourceId, factKey, jurisdictionIso3: iso3 });
  return { originator: 1, republisher: 2, compilation: 3, unverified: 4 }[relationship];
}

function choiceOf(output: ResolverOutput, records: readonly SourceRecord[], iso3: string | null): ChoiceCode {
  const shown = output.canonical;
  if (!shown) return "none";
  switch (output.decisionReason) {
    case "agreement":
      return "agreement";
    case "cia_default_group_a":
      return "factbook_fixed";
    case "cia_default_group_c":
      return "factbook_text";
    case "canonical_only_legacy":
      return "legacy";
    case "no_active_rows":
      return "none";
    case "single_source":
    case "fresher_winner":
    case "incumbent_held":
  }
  if (shown.valueType === "projected") return "forecast";
  const rivals = records.filter((record) => record.role === "measurement").map((record) => record.row);
  if (rivals.length === 0) return "only";
  if (shown.factGroup !== "B") return "other_record";

  const rank = (row: FactRow) => publisherRank(row.sourceId, output.factKey, iso3);
  const goesBefore = (row: FactRow) =>
    dataDate(row) - dataDate(shown) || rank(shown) - rank(row) || shown.sourceId.localeCompare(row.sourceId);
  const ahead = rivals.filter((row) => goesBefore(row) > 0);
  if (ahead.length > 0) {
    const growth = isAnnualYoy(shown.growthMethodology) && ahead.some((row) => !isAnnualYoy(row.growthMethodology));
    return growth ? "comparable_growth" : "held_back";
  }
  const tied = rivals.filter((row) => dataDate(row) === dataDate(shown));
  if (tied.length === 0) return "newest";
  return tied.some((row) => rank(row) === rank(shown)) ? "alphabetical" : "publisher_order";
}

const said = (record: SourceRecord) => publisherWords(record.row.sourceId).said;
const all = (records: readonly SourceRecord[]) => joinWords(records.map(said));
const printsLater = (record: SourceRecord) =>
  record.row.dataVintageYear !== null && record.year !== null && record.row.dataVintageYear !== record.year;

/** "The IMF’s figure is a forecast for 2031." */
function forecastSentence(records: readonly SourceRecord[]): string {
  const forecasts = records.filter((record) => record.role === "forecast");
  if (forecasts.length === 0) return "";
  if (forecasts.length > 1) return ` ${capital(all(forecasts))} give forecasts.`;
  const [forecast] = forecasts;
  const shown = records.find((record) => record.role === "shown");
  const counts = !shown || forecast.basis === shown.basis ? "" : isPriceBasis(forecast.basis ?? "") ? ", in other prices" : ", counted another way";
  return ` ${capital(possessive(said(forecast)))} figure is a forecast for ${forecast.when}${counts}.`;
}

/** One or two plain sentences on why the value on the page is this one. */
function choiceSentence(code: ChoiceCode, records: readonly SourceRecord[], iso3: string | null, /** The trace says a guard turned a newer record away. */ guarded: boolean): string {
  const shown = records.find((record) => record.role === "shown");
  const others = records.filter((record) => record.role === "measurement");
  if (code === "none" || !shown) {
    const unused = records.filter((record) => record.role === "not_used");
    if (unused.length === 0) return "Civica holds no value for this.";
    return `No value is shown. ${unused.length === 1 ? "The only record Civica holds was" : `All ${unused.length} records Civica holds were`} set aside.`;
  }

  // A record dated ahead of its data, such as an estimate published for the year to come.
  const redated = others.filter((record) => printsLater(record) && (record.year ?? 0) >= (shown.year ?? 0));
  const redatedSentence = redated
    .map((record) => ` ${capital(said(record))} ${record.year === shown.year ? "also " : ""}prints ${record.year}, but its estimate rests on ${record.row.dataVintageYear} data.`)
    .join("");
  const tied = others.filter((record) => dataDate(record.row) === dataDate(shown.row) && !redated.includes(record));
  const both = tied.length > 0 ? `${capital(all([shown, ...tied]))} ${tied.length === 1 ? "both" : "all"} have ${shown.when}. ` : "";
  const me = capital(said(shown));
  const { projection } = shown;
  const repeated = projection !== null && shown.repeats ? ` that ${said(shown)} repeats` : "";
  /** "The newest measurement", unless its producer never measured it. */
  const best = (word: string, where = "") =>
    projection ? `${word} figure${where}, ${projection.by === "IMF" ? "an" : "a"} ${projectionWords(projection)}${repeated}` : `${word} measurement${where}`;
  const nature = projection ? ` It is ${projection.by === "IMF" ? "an" : "a"} ${projectionWords(projection)}.` : "";

  switch (code) {
    case "only": {
      // Without a Factbook record the Factbook may still print a figure that Civica has not compared.
      const where = records.some((record) => record.row.sourceId === CIA) ? "Civica holds" : "in this comparison";
      const only = shown.number === null || shown.year === null ? `The only record ${where}` : best("The only", ` ${where}`);
      return `${only}.${forecastSentence(records)}`;
    }
    case "forecast":
      return `Civica holds no measurement. This is ${possessive(said(shown))} forecast for ${shown.when}.`;
    case "newest": {
      if (redatedSentence) return `${best("The newest")}.${redatedSentence}`;
      // Another publisher of the same year that names no month is not older: its day is not known.
      const sameYear = others.filter((record) => record.year !== null && record.year === shown.year);
      if (sameYear.length > 0 && shown.when !== String(shown.year) && sameYear.every((record) => record.when === String(record.year))) {
        const [has, gives] = sameYear.length === 1 ? ["has", "gives"] : ["have", "give"];
        return `${best("The newest")}. ${capital(all(sameYear))} also ${has} ${shown.year} but ${gives} only the year, which counts as January 1.`;
      }
      const [first, ...more] = others;
      if (more.length === 0) return `${best("The newest")}. ${capital(possessive(said(first)))} is ${first.year === null ? "undated" : `for ${first.when}`}.`;
      const years = [...new Set(others.map((record) => record.year ?? 0))].sort((a, b) => b - a);
      if (years[0] === shown.year) return `${best("The newest")}. The others are dated earlier.`;
      return `${best("The newest")}. The others are for ${years[0]}${years.length > 1 ? " or earlier" : ""}.`;
    }
    case "publisher_order": {
      const start = both || `${best("The newest")}. `;
      const more = `${both ? nature : ""}${redatedSentence}`;
      if (isNsoForJurisdiction(shown.row.sourceId, iso3)) return `${start}${me} is the national statistics office, so it goes first.${more}`;
      const repeats = tied.filter((record) => record.lineage.relationship === "republisher");
      if (repeats.length > 0) {
        if (repeats.some((record) => record.repeats === false)) {
          return `${start}${me} goes first because ${all(repeats)} ${repeats.length === 1 ? "publishes" : "publish"} other producers’ figures.${more}`;
        }
        const own = repeats.every((record) => record.lineage.familyId === shown.lineage.familyId);
        const { round } = factFormat(shown.row.factKey);
        const equal = repeats.every((record) => record.number !== null && shown.number !== null && round(record.number) === round(shown.number));
        const does = own && !equal ? "draws on it" : `repeats ${own ? "its figure" : "another producer’s figure"}`;
        return `${start}${me} goes first because ${all(repeats)} ${repeats.length === 1 ? does : does.replace(/^(\w+)s /, "$1 ")}.${more}`;
      }
      const compiled = tied.filter(isCompilation);
      if (compiled.length > 0) {
        const one = compiled.length === 1;
        return `${start}${me} goes first because ${all(compiled)} ${one ? "is a compilation and does" : "are compilations and do"} not say where the figure comes from.${more}`;
      }
      return `${start}${me} goes first in Civica’s order of publishers.${more}`;
    }
    case "alphabetical":
      return `${both}${capital(all([shown, ...tied.filter((record) => publisherRank(record.row.sourceId, record.row.factKey, iso3) === publisherRank(shown.row.sourceId, shown.row.factKey, iso3))]))} rank equally, so alphabetical order decides.${nature}${redatedSentence}`;
    case "comparable_growth":
      return "The newest figure that compares a year with the year before. Newer ones measure growth another way.";
    case "held_back": {
      const newer = others.filter((record) => dataDate(record.row) >= dataDate(shown.row));
      return guarded
        ? `A newer figure is held back: ${all(newer)} did not pass a check.`
        : `There is a newer figure from ${all(newer)}, which Civica’s rule did not choose. Every step says how it was decided.`;
    }
    case "agreement":
      return `The sources agree within the margin set for this fact, so ${possessive(said(shown))} record stays.`;
    case "factbook_fixed":
      return "For names, areas, and other fixed facts the Factbook’s record stays until a reviewer signs off a change.";
    case "factbook_text":
      return "For descriptions the Factbook’s wording stays. Other sources are kept beside it.";
    case "other_record":
      return `The Factbook has no record of this, so ${possessive(said(shown))} is shown.`;
    case "legacy":
      return CHOICE_RULES.legacy;
  }
}

/* ── The six steps ──────────────────────────────────────────────────── */

function stepSentence(
  step: ResolverOutput["decisionTrace"][number],
  code: ChoiceCode,
  records: readonly SourceRecord[],
): string {
  const shown = records.find((record) => record.role === "shown");
  const count = (role: SourceRecord["role"]) => records.filter((record) => record.role === role).length;
  switch (step.code) {
    case "row_eligibility": {
      const unused = count("not_used");
      return `${plural(records.length, "record")} held, ${unused === 0 ? "none" : unused} set aside.`;
    }
    case "measurement_partition": {
      if (shown?.row.valueType === "projected") return `No measurement, so ${plural(count("forecast") + 1, "forecast")} stood in.`;
      const forecasts = count("forecast");
      const projections = records.filter((record) => record.projection && (record.role === "shown" || record.role === "measurement"));
      const held = plural(count("measurement") + (shown ? 1 : 0), projections.length > 0 ? "figure" : "measurement");
      const called = projections.length === 0 ? "" : `, ${projections.length} of them ${projections.length === 1 ? "a projection" : "projections"} by ${joinWords([...new Set(projections.map(({ projection }) => (projection!.by === "UN" ? "the UN’s" : "the IMF’s")))])} own account`;
      return `${held}${called}${forecasts > 0 ? `, ${plural(forecasts, "forecast")} kept apart` : ""}.`;
    }
    case "source_lineage": {
      if (!shown) return "No record is shown.";
      const me = capital(said(shown));
      if (shown.lineage.relationship === "compilation") {
        return `${me} is a compilation. It does not say where the figure comes from, so it never counts as independent support.`;
      }
      if (shown.lineage.relationship === "unverified") return `Nobody has checked where ${possessive(said(shown))} figure comes from, so it never counts as independent support.`;
      if (shown.repeats === false) return `${me} takes it from another producer, not from the UN.`;
      const family = familyWords(shown.lineage.familyId);
      return shown.lineage.relationship === "republisher" && family
        ? `${me} ${shown.row.sourceId === "un_data" ? "publishes" : "repeats"} ${family}.`
        : `${me} produces it.`;
    }
    case "precedence_rule":
      return CHOICE_RULES[code];
    case "guard_result":
      return GUARD_OUTCOMES[step.outcome] ?? "The result of this check is not recorded.";
    case "canonical_selection":
      return shown ? `${capital(said(shown))}, ${shown.when}.` : "Nothing is shown.";
  }
}

/* ── Rows ───────────────────────────────────────────────────────────── */

/** Who really made the figure, when another record on the card comes from the same producer. */
function producerRemark(record: SourceRecord, records: readonly SourceRecord[], factKey: string): string | null {
  if (isCompilation(record)) return record.role === "shown" ? RELATIONSHIPS[record.lineage.relationship] : null;
  if (record.role === "forecast" || record.row.sourceId === "un_data") return null;
  if (record.repeats === false) return FROM_ANOTHER_PRODUCER;
  const kin = records.filter(
    (other) => other !== record && !isCompilation(other) && (other.role === "shown" || other.role === "measurement") && other.lineage.familyId === record.lineage.familyId,
  );
  const origin =
    kin.find((other) => other.row.sourceId === "un_data") ??
    kin.find((other) => other.lineage.relationship === "originator") ??
    kin.find((other) => other.role === "shown");
  if (origin && record.lineage.relationship !== "originator") {
    const { round } = factFormat(factKey);
    const same =
      origin.year === record.year &&
      record.number !== null &&
      origin.number !== null &&
      round(origin.number) === round(record.number);
    return same ? `Repeats ${possessive(said(origin))} figure` : `Same producer as ${said(origin)}`;
  }
  if (origin) return `Same producer as ${said(origin)}`;
  const family = record.lineage.relationship === "republisher" ? familyWords(record.lineage.familyId) : null;
  return family ? `Repeats ${family}` : null;
}

/** Money always says whose dollars; any other way of counting only when the records mix them. */
function basisRemark(record: SourceRecord, records: readonly SourceRecord[]): string | null {
  const mixed = records.some((other) => other.basis !== record.basis);
  return record.basis && (mixed || isPriceBasis(record.basis)) ? capital(record.basis) : null;
}

function readerRow(record: SourceRecord, records: readonly SourceRecord[], factKey: string, storedUrl: string | null, label: string): ReaderRow {
  const { row, role } = record;
  const words = publisherWords(row.sourceId, label);
  const isFile = storedUrl !== null && storedUrl !== words.page && DATA_FILE.test(storedUrl);
  const readable = storedUrl !== null && !isFile && row.sourceId !== CIA ? storedUrl : null;
  const remark =
    role === "not_used"
      ? unusedRecordWords(row.status, row.statusReason, factFormat(factKey).value)
      : [factKey === "vdem_row" ? regimeDefinition(row.factValue)?.replace(/\.$/, "") : null, basisRemark(record, records), record.projection ? projectionWords(record.projection) : null, producerRemark(record, records, factKey)].filter(Boolean).join(". ") || null;
  return {
    sourceId: row.sourceId,
    publisher: words.name,
    role,
    display: displayValue(record, factKey),
    number: record.number,
    year: record.year,
    when: (role === "forecast" || row.valueType === "projected") && record.year !== null ? `forecast for ${record.when}` : record.when,
    basis: record.basis,
    projection: record.projection ? projectionWords(record.projection) : null,
    remark,
    pageUrl: readable ?? words.page ?? null,
    fileUrl: isFile ? storedUrl : null,
    edition: editionWords(statedPublisherVintage(row.upstreamVintageLabel)),
  };
}

/* ── The whole ──────────────────────────────────────────────────────── */

export function describeSources(
  output: ResolverOutput,
  factKey: string,
  iso3: string | null,
  caller: { urlOf: (row: FactRow) => string | null; nameOf: (sourceId: string) => string },
): { rows: { row: FactRow; reader: ReaderRow }[]; comparison: FactSourceComparison } {
  const records = readRecords(output, factKey, iso3);
  const code = choiceOf(output, records, iso3);
  const count = (role: SourceRecord["role"]) => records.filter((record) => record.role === role).length;
  const spread = measureSpread(records, factKey);
  const sources = records.length - count("not_used");
  const forecasts = records.filter((record) => record.role === "forecast" || (record.role === "shown" && record.row.valueType === "projected")).length;
  return {
    rows: records.map((record) => ({
      row: record.row,
      reader: readerRow(record, records, factKey, caller.urlOf(record.row), caller.nameOf(record.row.sourceId)),
    })),
    comparison: {
      title: factTitle(factKey),
      unit: records[0]?.role === "shown" && records[0].number !== null ? factFormat(factKey).unit : null,
      choice: { code, sentence: choiceSentence(code, records, iso3, output.decisionTrace.some((step) => step.outcome === "challenger_rejected")) },
      steps: output.decisionTrace.map((step) => ({ code: step.code, title: STEP_TITLES[step.code], sentence: stepSentence(step, code, records) })),
      spread,
      differs: spread.kind === "apart",
      ...describeSpread(spread, sources, forecasts, commonOrigin(records, spread), areIdentical(records, spread.year), records[0]?.projection ? `${records[0].projection.by} projection` : "measurement"),
      ticks: sharedTicks(records, factKey),
      sources,
      forecasts,
    },
  };
}

/** The page's own mark: whether two measurements for the year shown still differ after rounding. */
export function sourcesDiffer(output: ResolverOutput, factKey: string = output.factKey): boolean {
  return measureSpread(readRecords(output, factKey, output.jurisdictionIso3 ?? null), factKey).kind === "apart";
}

/** What the value shown counts, where its publishers count differently: "in current international dollars". */
export function shownBasis(output: ResolverOutput, factKey: string = output.factKey): string | null {
  return output.canonical ? seriesBasis(factKey, output.canonical.sourceId, output.canonical.sourceUrl) : null;
}

/** "UN projection made in 2024", when the value shown is one that the store keeps among measurements. */
export function shownProjection(output: ResolverOutput, factKey: string = output.factKey): string | null {
  const found = output.canonical ? publisherProjection({ ...output.canonical, factKey }, output.all, output.jurisdictionIso3 ?? null) : null;
  return found ? projectionWords(found) : null;
}

/** The year or month the value shown is for, as its publisher prints it. */
export function shownWhen(output: ResolverOutput): string | null {
  if (!output.canonical) return null;
  const { when } = printedDate(output.canonical);
  return when === NO_YEAR ? null : when;
}
