import type { SourceNote } from "@/lib/provenance/source-notes";
import { CALCULATION_NOTES, createSourceNotes, type PublisherSource } from "@/lib/provenance/source-notes";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";
import { joinWords } from "@/lib/charts/words";
import { writtenDate } from "@/lib/country/dates";
import { REGIME_PAPER } from "@/lib/country/regime-definitions";
import { publisherWords } from "@/lib/factbook/reconcile/reader-language";
import { readThroughWords } from "@/lib/indicators/history-catalog";

/** Civica's own arithmetic on this page, each in a sentence. */
const CALCULATIONS = {
  gap: CALCULATION_NOTES.gap,
  majority: "Civica took one more than half of a chamber’s seats as a majority and compared it with the seats of the largest party. Shares are seats divided by the size of the chamber, or by the seats of the vote where a result is drawn.",
  margin: "Civica subtracted one printed share of the vote from the other.",
  decade: "Civica compared the last value with the one ten years earlier, both rounded as printed. A change no wider than the publisher’s interval, or under 2% of the scale, is not counted as one.",
  term: "Civica added the length of the term to the last election for the same chamber or for a president. Nobody has set this date.",
  extremes: "Civica picked the lowest and the highest value of the series.",
} as const;

type MeasurePublisher = "vdem" | "wgi" | "fh" | "ti" | "undp";
export type PublisherKey = MeasurePublisher | "cia" | "wikidata" | "roster" | "ipu" | "idea" | "regimes";
/** The publisher of a reconciled figure, by its source id. */
type FigureSource = `figure-${string}`;
export type NoteKey = PublisherKey | FigureSource | keyof typeof CALCULATIONS;
export type Cite = (...keys: readonly NoteKey[]) => SourceNote[];

/** The source id behind each numbered note. */
export const NOTE_SOURCES: Readonly<Record<PublisherKey, string>> = {
  cia: "cia_factbook",
  wikidata: "wikidata",
  roster: "cia_world_leaders",
  ipu: "ipu_parline",
  idea: "international_idea",
  vdem: "vdem",
  wgi: "worldbank_wgi",
  fh: "freedom_house",
  ti: "transparency_intl",
  undp: "undp_hdi",
  regimes: "vdem",
};

/** The note of whoever publishes a figure. */
export function noteOfSource(sourceId: string): PublisherKey | FigureSource {
  const known = (Object.keys(NOTE_SOURCES) as PublisherKey[]).find((key) => NOTE_SOURCES[key] === sourceId);
  return known ?? `figure-${sourceId}`;
}

/** The source id of a listed note, from its anchor. */
export const sourceOfNote = (noteId: string): string => {
  const key = noteId.replace(/^source-/, "");
  return NOTE_SOURCES[key as PublisherKey] ?? key.replace(/^figure-/, "");
};

/**
 * The publishers of the five measures, as both pages of a country cite them.
 * `spans` gives the first and last year held of each.
 */
export function measurePublishers(readOn: (sourceId: string) => string | null, spans: Readonly<Partial<Record<PublisherKey, string>>>) {
  const of = (key: MeasurePublisher, name: string, url: string): PublisherSource => ({ source: NOTE_SOURCES[key], retrievedAt: readOn(NOTE_SOURCES[key]), edition: spans[key], name: `${name}${readThroughWords(NOTE_SOURCES[key])}`, url });
  return {
    vdem: of("vdem", "V-Dem, Liberal Democracy Index", "https://www.v-dem.net/data/the-v-dem-dataset/"),
    wgi: of("wgi", "World Bank, Worldwide Governance Indicators", "https://www.worldbank.org/en/publication/worldwide-governance-indicators"),
    fh: of("fh", "Freedom House, Freedom in the World", "https://freedomhouse.org/report/freedom-world"),
    ti: of("ti", "Transparency International, Corruption Perceptions Index", "https://www.transparency.org/en/cpi"),
    undp: of("undp", "UNDP, Human Development Reports", "https://hdr.undp.org/data-center"),
  } satisfies Record<MeasurePublisher, PublisherSource>;
}

/** The numbered notes of one country's page. `readOn` gives the day this country's rows were last read from a source. */
export function countryNotes({ readOn, regimeEdition, rosterDate, spans, seatVotes, figures }: {
  readOn: (sourceId: string) => string | null;
  /** The edition V-Dem's class was read from, in words. */
  regimeEdition: string | null;
  /** The day printed on the cabinet roster. */
  rosterDate: string | null;
  /** First and last year held of each series. */
  spans: Readonly<Partial<Record<PublisherKey, string>>>;
  /** The months of the votes behind the seats, the lower chamber's first. */
  seatVotes: readonly string[];
  /** The publishers of the figures at the top of the page, and the edition each came from. */
  figures: readonly { sourceId: string; edition: string | null }[];
}) {
  const of = (key: PublisherKey, more: { name?: string; edition?: string; url?: string } = {}) => ({ source: NOTE_SOURCES[key], retrievedAt: readOn(NOTE_SOURCES[key]), edition: spans[key], ...more });
  const wikidataRead = readOn(NOTE_SOURCES.wikidata);
  const known: Record<PublisherKey, PublisherSource> = {
    cia: { ...of("cia", { name: "CIA World Factbook, January 2026", edition: "Archived edition of January 2026", url: "https://github.com/factbook/factbook.json" }), retrievedAt: CIA_FACTBOOK_RETRIEVED_AT },
    wikidata: of("wikidata", { name: wikidataRead ? `Wikidata, ${writtenDate(wikidataRead)}` : undefined, edition: "The live record", url: "https://www.wikidata.org/" }),
    roster: of("roster", { name: rosterDate ? `CIA World Leaders, ${rosterDate}` : undefined, edition: rosterDate ? `Roster of ${rosterDate}` : undefined, url: "https://www.cia.gov/resources/world-leaders/foreign-governments" }),
    ipu: of("ipu", { name: seatVotes.length > 0 ? `IPU Parline, ${seatVotes.length > 1 ? "elections" : "election"} of ${joinWords(seatVotes)}` : undefined, edition: "Result of each chamber’s last election", url: "https://data.ipu.org/" }),
    idea: of("idea", { name: "International IDEA, Voter Turnout Database", edition: "The live database", url: "https://www.idea.int/data-tools/data/voter-turnout-database" }),
    ...measurePublishers(readOn, spans),
    regimes: of("regimes", { name: "V-Dem, Regimes of the World", edition: regimeEdition ?? undefined, url: REGIME_PAPER.url }),
  };
  const more = Object.fromEntries(
    figures.map(({ sourceId, edition }) => [`figure-${sourceId}`, { source: sourceId, name: publisherWords(sourceId).name, edition: edition ? edition.charAt(0).toUpperCase() + edition.slice(1) : undefined, url: publisherWords(sourceId).page, retrievedAt: readOn(sourceId) }]),
  ) as Record<FigureSource, PublisherSource>;
  return createSourceNotes<PublisherKey | FigureSource, keyof typeof CALCULATIONS>({ publishers: { ...known, ...more }, calculations: CALCULATIONS });
}
