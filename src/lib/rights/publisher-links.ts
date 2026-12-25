/**
 * Where a reader is sent for a source.
 *
 * A pending record's `termsUrl` is the pipeline's access address
 * (`canonicalUrl` in the source-input manifest): an API base, a feed, or a data
 * file, which shows a person an error or starts a download. That address is a
 * pipeline contract and stays as it is; this map holds the publisher's own page
 * for the same source. It says nothing about the terms, so the label is
 * "Publisher site" until a review has verified them.
 */
import type { SourceRightsRecord } from "./manifest";

const PUBLISHER_PAGES: Readonly<Record<string, string>> = {
  amnesty: "https://www.amnesty.org/en/",
  bundestag_dip: "https://dip.bundestag.de/",
  camara_br: "https://dadosabertos.camara.leg.br/",
  civicus_monitor: "https://monitor.civicus.org/",
  congress_gov: "https://www.congress.gov/",
  eurostat: "https://ec.europa.eu/eurostat",
  fao_faostat: "https://www.fao.org/faostat/en/",
  freedom_house: "https://freedomhouse.org/report/freedom-world",
  gdelt: "https://www.gdeltproject.org/",
  hrw: "https://www.hrw.org/",
  ibge_br: "https://www.ibge.gov.br/en/",
  ilo_ilostat: "https://ilostat.ilo.org/",
  insee_fr: "https://www.insee.fr/en/accueil",
  international_idea:
    "https://www.idea.int/data-tools/data/voter-turnout-database",
  ipu_parline: "https://data.ipu.org/",
  legisinfo_ca: "https://www.parl.ca/legisinfo/en/overview",
  oecd_stat: "https://data-explorer.oecd.org/",
  ons_uk: "https://www.ons.gov.uk/",
  senado_br: "https://www12.senado.leg.br/dados-abertos",
  statcan_ca: "https://www.statcan.gc.ca/en/start",
  transparency_intl: "https://www.transparency.org/en/cpi",
  uk_parliament: "https://bills.parliament.uk/",
  un_data: "https://population.un.org/wpp/",
  undp_hdi: "https://hdr.undp.org/data-center",
  unesco_uis: "https://uis.unesco.org/",
  us_census: "https://www.census.gov/",
  vdem: "https://www.v-dem.net/data/the-v-dem-dataset/",
  who_gho: "https://www.who.int/data/gho",
  wto_stats: "https://stats.wto.org/",
};

export function publisherLink(
  record: Pick<SourceRightsRecord, "sourceId" | "termsUrl" | "reviewStatus">,
): { href: string; label: "Publisher terms" | "Publisher site" } {
  return record.reviewStatus === "verified"
    ? { href: record.termsUrl, label: "Publisher terms" }
    : {
        href: PUBLISHER_PAGES[record.sourceId] ?? record.termsUrl,
        label: "Publisher site",
      };
}
