import { sourceRights } from "@/lib/rights/manifest";

export interface CountryFile {
  name: string;
  holds: string;
  links: readonly (readonly [format: "CSV" | "JSON", href: string])[];
}

/**
 * The files that would have something in them for this country, from the rows
 * the page itself has read. A file whose address would answer "not found",
 * "not allowed" or with a head and no rows is left out.
 */
export function countryFiles({ slug, facts, evidence, series, officeholders }: {
  slug: string;
  /** Kinds of fact with a chosen value. */
  facts: number;
  /** The evidence release has a row for the country. */
  evidence: boolean;
  series: readonly { sourceId: string; points: readonly unknown[] }[];
  officeholders: number;
}): CountryFile[] {
  const at = `/api/countries/${encodeURIComponent(slug)}`;
  const files: CountryFile[] = [];
  if (facts > 0) {
    files.push({ name: "Facts", holds: "One value for each fact, with its source, year, and terms, and the figures not chosen.", links: [["CSV", `${at}/export?format=csv&as_of=live`], ["JSON", `${at}/export?format=json&as_of=live`]] });
  }
  if (evidence) {
    files.push({ name: "Governance evidence", holds: "The estimates of one year with their ranges, and a link to each publisher’s file.", links: [["JSON", `/api/governance-evidence/${encodeURIComponent(slug)}`]] });
  }
  if (series.some(({ sourceId, points }) => points.length > 0 && sourceRights(sourceId)?.publicExport === "allowed")) {
    files.push({ name: "Indicator history", holds: "Every year of the series Civica may pass on. The JSON names the ones it may not.", links: [["CSV", `${at}/indicator-history?format=csv`], ["JSON", `${at}/indicator-history?format=json`]] });
  }
  if (officeholders > 0) {
    files.push({ name: "Officeholders", holds: "Current and former, with the dates on record.", links: [["JSON", `${at}/leaders`]] });
  }
  return files;
}
