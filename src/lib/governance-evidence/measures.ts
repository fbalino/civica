/**
 * How the five governance measures are shown: names, the publisher's own scale
 * and what its ends mean, and what the publisher calls its interval. Values
 * come from the frozen release (`src/lib/ci/governance-evidence.ts`).
 */
import type { NativeScale } from "@/components/charts/distribution/figure";
import type {
  GOVERNANCE_EVIDENCE_INDICATORS,
  GovernanceEvidenceRow,
} from "@/lib/ci/governance-evidence";
import { formatChartValue } from "@/lib/charts/format";
import { capital } from "@/lib/text/case";

export type EvidenceMeasureId = (typeof GOVERNANCE_EVIDENCE_INDICATORS)[number]["identity"];

export interface EvidenceMeasure {
  id: EvidenceMeasureId;
  /** Safe in an address. */
  slug: string;
  /** What is measured, in two or three words. */
  name: string;
  /** Begins like the names in PUBLISHER_COLORS, so that the publisher keeps its color. */
  publisher: string;
  /** The publisher's name for the measure. */
  measure: string;
  /** What it covers, as the publisher defines it. */
  covers: string;
  scale: NativeScale & { lowMeans: string; highMeans: string };
  /** What the publisher calls its interval; null where it publishes none for a country. */
  interval: string | null;
  /** Something a reader must know about the figure itself. */
  caution?: string;
  /** Said beside the numbers where, unlike on the other measures, less is more: "Lower is freer". */
  reversed?: string;
  /** Civica's arithmetic behind the figure, as registered in `src/lib/provenance/publisher-attribution.ts`. */
  calculation?: string;
}

const SHOWN: Record<EvidenceMeasureId, Omit<EvidenceMeasure, "id">> = {
  "vdem:v2x_libdem": {
    slug: "liberal-democracy",
    name: "Liberal democracy",
    publisher: "V-Dem",
    measure: "Liberal Democracy Index",
    covers: "Elections, civil liberties, the rule of law, and checks on executive power.",
    scale: { low: 0, high: 1, ticks: [0, 0.5, 1], lowMeans: "less liberal-democratic", highMeans: "more liberal-democratic", format: { digits: 3 } },
    interval: "Credible region",
  },
  "worldbank_wgi:va.est": {
    slug: "voice",
    name: "Voice and accountability",
    publisher: "World Bank, WGI",
    measure: "Voice and Accountability estimate",
    covers: "Whether people can choose their government, speak, associate, and read free media.",
    scale: { low: -2.5, high: 2.5, ticks: [-2.5, 0, 2.5], lowMeans: "weaker", highMeans: "stronger", format: { digits: 2 } },
    interval: "90% interval",
  },
  "worldbank_wgi:rl.est": {
    slug: "rule-of-law",
    name: "Rule of law",
    publisher: "World Bank, WGI",
    measure: "Rule of Law estimate",
    covers: "Confidence in contracts, property rights, the police, and the courts, and the likelihood of crime and violence.",
    scale: { low: -2.5, high: 2.5, ticks: [-2.5, 0, 2.5], lowMeans: "weaker", highMeans: "stronger", format: { digits: 2 } },
    interval: "90% interval",
  },
  "freedom_house:pr_cl_total": {
    slug: "rights",
    name: "Political rights and civil liberties",
    publisher: "Freedom House",
    measure: "Freedom in the World ratings, added",
    covers: "Two ratings from 1 to 7, one for political rights and one for civil liberties.",
    scale: { low: 2, high: 14, fromHigh: true, ticks: [14, 8, 2], lowMeans: "freest", highMeans: "least free", format: { digits: 0 } },
    interval: null,
    caution: "Civica added the two ratings, which Freedom House publishes separately.",
    reversed: "Lower is freer",
    calculation: "freedom-house-ratings-sum/v1",
  },
  "transparency_intl:score": {
    slug: "corruption",
    name: "Perceived corruption",
    publisher: "Transparency International",
    measure: "Corruption Perceptions Index",
    covers: "How corrupt experts and business people take the public sector to be.",
    scale: { low: 0, high: 100, ticks: [0, 50, 100], lowMeans: "more corruption seen", highMeans: "less corruption seen", format: { maxDigits: 1 } },
    interval: "Confidence interval",
  },
};

/**
 * In the order of the evidence contract, which a test compares with this list.
 * The contract itself stays on the server: it reads the release files.
 */
export const EVIDENCE_MEASURES: readonly EvidenceMeasure[] = (Object.keys(SHOWN) as EvidenceMeasureId[]).map((id) => ({ id, ...SHOWN[id] }));

/** One country's figure on one measure. */
export interface EvidenceValue {
  key: string;
  name: string;
  value: number;
  interval?: { low: number; high: number };
}

/** The value a stored row draws, or null when the publisher gives none. */
export function evidenceValue(
  country: { slug: string; name: string },
  { value, uncertaintyLower: low, uncertaintyUpper: high }: Pick<GovernanceEvidenceRow, "value" | "uncertaintyLower" | "uncertaintyUpper">,
): EvidenceValue | null {
  if (value === null) return null;
  return { key: country.slug, name: country.name, value, ...(low === null || high === null ? null : { interval: { low, high } }) };
}

/**
 * Why a country has no figure, for use after its name. The release stores a code for
 * it; a code that is not known here claims only what the release holds.
 */
export function evidenceAbsence({ publisher }: Pick<EvidenceMeasure, "publisher">, year: number, code: string | null | undefined): string {
  return code === "source_no_observation_for_jurisdiction_period"
    ? `${publisher} publishes no figure for ${year}`
    : `Civica has no figure for ${year}`;
}

const COUNTS = ["no", "one", "two", "three", "four", "five", "six"];
const inWords = (count: number) => COUNTS[count] ?? String(count);

/** What the release holds for one country, for the title of its page: only publishers that have a figure are counted. */
export function heldInWords(country: string, year: number, rows: readonly Pick<GovernanceEvidenceRow, "sourceId" | "value">[]): { title: string; figures: string } {
  const held = rows.filter(({ value }) => value !== null);
  const publishers = new Set(held.map(({ sourceId }) => sourceId)).size;
  if (held.length === 0) return { title: `${country}, without published figures`, figures: `None of the publishers gives a figure for ${year}.` };
  const figures = held.length === rows.length ? `${capital(inWords(held.length))} figures for ${year}` : `${capital(inWords(held.length))} of ${inWords(rows.length)} figures for ${year}`;
  return { title: `${country}, measured by ${inWords(publishers)} ${publishers === 1 ? "publisher" : "publishers"}`, figures: `${figures}, each on its publisher’s own scale, with the interval the publisher gives.` };
}

/** How many publishers cover how much of the world, counted from the figures drawn. Null when there are none to count. */
export function reachInWords(world: Readonly<Record<string, readonly EvidenceValue[]>>, states: number): string | null {
  const held = EVIDENCE_MEASURES.flatMap(({ id }) => (world[id]?.length ? [{ source: id.split(":")[0], count: world[id].length }] : []));
  if (held.length === 0 || states === 0) return null;
  const publishers = new Set(held.map(({ source }) => source)).size;
  const [least, most] = [Math.min(...held.map(({ count }) => count)), Math.max(...held.map(({ count }) => count))];
  return `${capital(inWords(publishers))} ${publishers === 1 ? "publisher measures" : "publishers measure"} how countries are governed. A measure covers ${least === most ? least : `${least} to ${most}`} of ${states} sovereign states.`;
}

/** Prints as everywhere on the evidence pages: the publisher's decimals and a true minus. */
export const evidenceText = ({ scale }: EvidenceMeasure, value: number) => formatChartValue(value, scale.format);

/**
 * Other countries that this one cannot be told apart from: those whose
 * interval meets its own, or, where the publisher gives no interval to anyone,
 * those with the same figure. Null when that cannot be said: the country has no
 * figure, or lacks the interval others have.
 */
export function alike(values: readonly EvidenceValue[], key: string): number | null {
  const own = values.find((item) => item.key === key);
  if (!own || (!own.interval && values.some(({ interval }) => interval))) return null;
  const others = values.filter((item) => item !== own);
  const range = own.interval;
  if (!range) return others.filter(({ value }) => value === own.value).length;
  return others.filter(({ interval }) => interval && interval.low <= range.high && interval.high >= range.low).length;
}
