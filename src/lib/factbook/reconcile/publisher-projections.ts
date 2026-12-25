/**
 * Figures that their own producer calls projections, although the store keeps
 * them among the measurements.
 *
 * The importers mark a row as projected by its year alone, so a figure for a
 * year that is over counts as measured. Producers draw the line elsewhere. The
 * UN's World Population Prospects of 2024 estimates 1950 to 2023, and its
 * figures for 2024 and later are projections ("Methodology of the United
 * Nations population estimates and projections", UN DESA/POP/2024/DC/NO. 10,
 * introduction). What a card says about such a figure follows the producer.
 * The resolver reads none of this: which figure is chosen, and which records
 * are weighed together, is the method's own business.
 */
import { factFormat, factNumber } from "./fact-format";
import type { FactRow } from "./types";

/** The last year each revision of World Population Prospects estimates. */
const LAST_ESTIMATE: Readonly<Record<string, number>> = { "2024": 2023 };

/** The facts both the UN and the World Bank publish from that work. */
const POPULATION_COUNTS = new Set(["population_total", "population_growth_rate"]);
const FROM_PROSPECTS = new Set([...POPULATION_COUNTS, "birth_rate", "death_rate", "fertility_rate", "life_expectancy_years", "infant_mortality_per_1000"]);

/**
 * Where the World Bank's population is not the UN's. It names three origins
 * for the series (the UN, national offices, Eurostat) and not which one a
 * country has, so this was read off the figures on December 25, 2026: SP.POP.TOTL
 * for 2024 and 2025 equals World Population Prospects 2024 to the last person
 * everywhere else.
 */
const COUNTED_NATIONALLY = new Set(
  ("ALB ARM ABW AUS AUT AZE BHR BLR BEL BGR CAN CHN HRV CUW CZE DNK EST FRO FIN FRA GEO DEU GRC GRL HKG HUN ISL IRL ISR ITA JPN KOR XKX KWT KGZ LVA LIE LTU LUX " +
    "MAC MLT MUS MDA MNG MNE NLD NZL MKD NOR POL PRT PRI QAT ROU RUS SMR SAU SRB SYC SGP SVK SVN ESP LKA SWE CHE SYR TGO TTO TUR ARE GBR USA VIR PSE").split(" "),
);

const yearOf = ({ asOf, factYear }: FactRow) => (asOf ? Number(asOf.slice(0, 4)) : factYear);

/** Whether a World Bank figure is the UN's own. Null: nothing held says so. */
export function repeatsProspects(row: FactRow, rows: readonly FactRow[], iso3: string | null): boolean | null {
  if (row.sourceId !== "world_bank" || !FROM_PROSPECTS.has(row.factKey)) return null;
  // The same year from both settles it.
  const un = rows.find((other) => other.sourceId === "un_data" && other.status === "active" && yearOf(other) === yearOf(row));
  const [own, theirs] = [factNumber(row), un ? factNumber(un) : null];
  if (own !== null && theirs !== null) {
    const { round } = factFormat(row.factKey);
    return round(own) === round(theirs);
  }
  return POPULATION_COUNTS.has(row.factKey) && iso3 ? !COUNTED_NATIONALLY.has(iso3) : null;
}

export interface PublisherProjection {
  /** Whose projection it is: "UN", "IMF". */
  by: string;
  /** The year it was made. */
  made: number;
}

/** Set when the producer of a figure stored as a measurement calls it a projection. */
export function publisherProjection(row: FactRow, rows: readonly FactRow[], iso3: string | null): PublisherProjection | null {
  if (row.valueType === "projected") return null;
  const year = yearOf(row);
  if (year === null) return null;
  // The outlook of April 2026 cannot have measured 2026.
  const outlook = row.sourceId === "imf_weo" ? Number(/^IMF WEO (\d{4})/.exec(row.upstreamVintageLabel ?? "")?.[1]) : Number.NaN;
  if (year >= outlook) return { by: "IMF", made: outlook };
  const un = row.sourceId === "un_data" ? row : repeatsProspects(row, rows, iso3) ? rows.find(({ sourceId }) => sourceId === "un_data") : undefined;
  if (!un || !FROM_PROSPECTS.has(row.factKey)) return null;
  const revision = /^UN WPP (\d{4}) Revision$/.exec(un.upstreamVintageLabel ?? "")?.[1];
  const last = revision ? LAST_ESTIMATE[revision] : undefined;
  return last !== undefined && year > last ? { by: "UN", made: Number(revision) } : null;
}

/** "UN projection made in 2024" */
export const projectionWords = ({ by, made }: PublisherProjection): string => `${by} projection made in ${made}`;

/** The same after the publisher's own name, which it does not repeat: "United Nations, 2024, projection made in 2024". */
export const projectionBeside = (words: string | null, sourceId: string): string | null => (sourceId === "un_data" || sourceId === "imf_weo" ? (words?.replace(/^\w+ /, "") ?? null) : words);
