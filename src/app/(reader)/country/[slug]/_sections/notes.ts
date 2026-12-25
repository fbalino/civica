import type { SourceNote } from "@/lib/provenance/source-notes";
import { CALCULATION_NOTES, createSourceNotes } from "@/lib/provenance/source-notes";
import { CIA_FACTBOOK_RETRIEVED_AT } from "@/lib/data/sources";

/** Civica's own arithmetic on this page, each in a sentence. */
const CALCULATIONS = {
  gap: CALCULATION_NOTES.gap,
  majority: "Civica took one more than half of a chamber’s seats as a majority and compared it with the seats of the largest party. Shares are seats divided by the size of the chamber.",
  margin: "Civica subtracted one printed share of the vote from the other.",
  decade: "Civica compared the last value of each measure with its value ten years earlier, both rounded as printed.",
  term: "Civica added the length of a chamber’s term to its last election. Nobody has set this date.",
  extremes: "Civica picked the lowest and the highest value of the series.",
} as const;

export type PublisherKey = "cia" | "wikidata" | "roster" | "ipu" | "idea" | "vdem" | "wgi" | "fh" | "ti" | "undp";
export type NoteKey = PublisherKey | keyof typeof CALCULATIONS;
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
};

/** The numbered notes of one country's page. `readOn` gives the day this country's rows were last read from a source. */
export function countryNotes({ readOn, rosterDate, spans }: {
  readOn: (sourceId: string) => string | null;
  /** The day printed on the cabinet roster. */
  rosterDate: string | null;
  /** First and last year held of each series. */
  spans: Readonly<Partial<Record<PublisherKey, string>>>;
}) {
  const of = (key: PublisherKey, more: { name?: string; edition?: string; url?: string } = {}) => ({ source: NOTE_SOURCES[key], retrievedAt: readOn(NOTE_SOURCES[key]), edition: spans[key], ...more });
  return createSourceNotes({
    publishers: {
      cia: { ...of("cia", { edition: "Archived edition of January 2026", url: "https://github.com/factbook/factbook.json" }), retrievedAt: CIA_FACTBOOK_RETRIEVED_AT },
      wikidata: of("wikidata", { edition: "The live record", url: "https://www.wikidata.org/" }),
      roster: of("roster", { edition: rosterDate ? `Roster of ${rosterDate}` : undefined, url: "https://www.cia.gov/resources/world-leaders/foreign-governments" }),
      ipu: of("ipu", { edition: "Result of each chamber’s last election", url: "https://data.ipu.org/" }),
      idea: of("idea", { name: "International IDEA, Voter Turnout Database", edition: "The live database", url: "https://www.idea.int/data-tools/data/voter-turnout-database" }),
      vdem: of("vdem", { name: "V-Dem, Liberal Democracy Index", url: "https://www.v-dem.net/data/the-v-dem-dataset/" }),
      wgi: of("wgi", { name: "World Bank, Worldwide Governance Indicators", url: "https://www.worldbank.org/en/publication/worldwide-governance-indicators" }),
      fh: of("fh", { name: "Freedom House, Freedom in the World", url: "https://freedomhouse.org/report/freedom-world" }),
      ti: of("ti", { name: "Transparency International, Corruption Perceptions Index", url: "https://www.transparency.org/en/cpi" }),
      undp: of("undp", { name: "UNDP, Human Development Reports", url: "https://hdr.undp.org/data-center" }),
    },
    calculations: CALCULATIONS,
  });
}
