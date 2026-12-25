/**
 * What a publisher's series counts: whose dollars, whose debt, which ages.
 *
 * The stored rows do not say it, and two publishers of one fact often count
 * differently. Each entry names the series its adapter requests, so the words
 * follow the publisher's own indicator code and cannot drift from it:
 * `series-basis.test.ts` reads the adapters and fails when a code changes,
 * when a series in dollars has no entry, or when a purchasing-power series
 * stands under a title that does not say so. It decides nothing: the resolver
 * never reads this file.
 */
interface SeriesBasis {
  /** The publisher's own code for the series, or its name for it. */
  code: string;
  /** Said after the figure: "in current international dollars". */
  basis: string;
}

const CURRENT_INTERNATIONAL = "in current international dollars";
/** What nearly every Factbook page says; the others are in `FACTBOOK_PRICES`. */
const FACTBOOK_DOLLARS = "in 2021 dollars";
const CURRENT_US = "in current US dollars";
const GENERAL_GOVERNMENT = "debt of all levels of government";
const YEAR_AVERAGE = "average for the year";
const LATEST_MONTH = "latest month against a year earlier";

const BASES: Readonly<Record<string, Readonly<Record<string, SeriesBasis>>>> = {
  gdp_ppp_usd_billions: {
    imf_weo: { code: "PPPGDP", basis: CURRENT_INTERNATIONAL },
    cia_factbook: { code: "Real GDP (purchasing power parity)", basis: FACTBOOK_DOLLARS },
  },
  gdp_ppp: { cia_factbook: { code: "Real GDP (purchasing power parity)", basis: FACTBOOK_DOLLARS } },
  gdp_per_capita_usd: {
    world_bank: { code: "NY.GDP.PCAP.PP.CD", basis: CURRENT_INTERNATIONAL },
    imf_weo: { code: "PPPPC", basis: CURRENT_INTERNATIONAL },
    cia_factbook: { code: "Real GDP per capita", basis: FACTBOOK_DOLLARS },
  },
  gdp_per_capita_ppp: { cia_factbook: { code: "Real GDP per capita", basis: FACTBOOK_DOLLARS } },
  // The Human Development Report 2025 prints this column as "(2021 PPP $)". The registry and the stored unit still say 2017.
  gni_per_capita_ppp_usd: { undp_hdi: { code: "gnipc", basis: "in 2021 international dollars" } },
  gdp_nominal_usd_billions: {
    world_bank: { code: "NY.GDP.MKTP.CD", basis: CURRENT_US },
    imf_weo: { code: "NGDPD", basis: CURRENT_US },
    cia_factbook: { code: "GDP (official exchange rate)", basis: CURRENT_US },
  },
  current_account_balance_usd: {
    world_bank: { code: "BN.CAB.XOKA.CD", basis: CURRENT_US },
    imf_weo: { code: "BCA", basis: CURRENT_US },
    cia_factbook: { code: "Current account balance", basis: CURRENT_US },
  },
  foreign_exchange_reserves_usd: { world_bank: { code: "FI.RES.TOTL.CD", basis: CURRENT_US } },
  exports_goods_services_usd: {
    world_bank: { code: "NE.EXP.GNFS.CD", basis: CURRENT_US },
    cia_factbook: { code: "Exports", basis: CURRENT_US },
  },
  imports_goods_services_usd: {
    world_bank: { code: "NE.IMP.GNFS.CD", basis: CURRENT_US },
    cia_factbook: { code: "Imports", basis: CURRENT_US },
  },
  exports_merchandise_usd: { wto_stats: { code: "ITS_MTV_AX", basis: CURRENT_US } },
  imports_merchandise_usd: { wto_stats: { code: "ITS_MTV_AM", basis: CURRENT_US } },
  median_household_income_usd: { us_census: { code: "DP03_0062E", basis: "in dollars of the survey year" } },
  public_debt_pct_gdp: {
    world_bank: { code: "GC.DOD.TOTL.GD.ZS", basis: "debt of the central government only" },
    imf_weo: { code: "GGXWDG_NGDP", basis: GENERAL_GOVERNMENT },
    eurostat: { code: "tipsgo10", basis: GENERAL_GOVERNMENT },
    oecd_stat: { code: "DSD_GOV@DF_GOV_2023", basis: GENERAL_GOVERNMENT },
    insee_fr: { code: "010777608", basis: GENERAL_GOVERNMENT },
    // Its notes say central government for some countries and all levels for others.
    cia_factbook: { code: "Public debt", basis: "levels of government differ by country" },
  },
  internet_users_pct: {
    world_bank: { code: "IT.NET.USER.ZS", basis: "share of people" },
    cia_factbook: { code: "Internet users", basis: "share of people" },
    us_census: { code: "DP02_0154PE", basis: "share of households with broadband" },
  },
  unemployment_rate_pct: {
    // The World Bank's series is the ILO's own model.
    world_bank: { code: "SL.UEM.TOTL.ZS", basis: "ILO model, ages 15 and over" },
    ilo_ilostat: { code: "UNE_2EAP_SEX_AGE_RT_A", basis: "ILO model, ages 15 and over" },
    imf_weo: { code: "LUR", basis: "each country’s own definition" },
    eurostat: { code: "une_rt_a", basis: "ages 15 to 74, year average" },
    us_census: { code: "S2301_C04_001E", basis: "ages 16 and over, year average" },
    ons_uk: { code: "MGSX", basis: "ages 16 and over, year average" },
    insee_fr: { code: "001688527", basis: "ages 15 and over, one quarter" },
    statcan_ca: { code: "2062815", basis: "ages 15 and over, one month" },
    ibge_br: { code: "4099", basis: "ages 14 and over, three months" },
    stats_sa: { code: "P0211", basis: "ages 15 to 64, one quarter" },
    cia_factbook: { code: "Unemployment rate", basis: "ages not stated" },
  },
  inflation_rate: {
    world_bank: { code: "FP.CPI.TOTL.ZG", basis: YEAR_AVERAGE },
    imf_weo: { code: "PCPIPCH", basis: YEAR_AVERAGE },
    cia_factbook: { code: "Inflation rate (consumer prices)", basis: YEAR_AVERAGE },
    insee_fr: { code: "011814640", basis: YEAR_AVERAGE },
    eurostat: { code: "prc_hicp_aind", basis: "average for the year, the EU’s harmonized index" },
    ons_uk: { code: "L55O", basis: "average for the year, with owners’ housing costs" },
    statcan_ca: { code: "41690973", basis: LATEST_MONTH },
    ibge_br: { code: "2265", basis: LATEST_MONTH },
    stats_sa: { code: "P0141", basis: LATEST_MONTH },
  },
};

const each = (pages: string, basis: string) => Object.fromEntries(pages.split(" ").map((page) => [page, basis]));
const OF_2015 = "montserrat eritrea cook-islands new-caledonia south-sudan french-polynesia cuba liechtenstein monaco british-virgin-islands anguilla yemen venezuela north-korea";
const UNSTATED = "in dollars of a year it does not state";

/**
 * The Factbook prices real GDP in 2021 dollars, except on these pages, whose
 * notes name another year or none. Read from all its pages in the archived
 * edition of January 2026 (public domain), by the last part of their address.
 */
const FACTBOOK_PRICES = {
  total: {
    ...each(`${OF_2015} jersey`, "in 2015 dollars"),
    ...each("american-samoa", "in 2016 dollars"),
    ...each("turkmenistan tokelau", "in 2017 dollars"),
    ...each("northern-mariana-islands", "in 2013 dollars"),
    ...each("taiwan niue saint-pierre-and-miquelon", UNSTATED),
  },
  perPerson: {
    ...each(OF_2015, "in 2015 dollars"),
    ...each("turkmenistan tokelau", "in 2017 dollars"),
    ...each("niue", "in 2009 dollars"),
    ...each("taiwan", "in current dollars"),
    ...each("guam falkland-islands-islas-malvinas", UNSTATED),
  },
} as const satisfies Record<string, Record<string, string>>;

const factbookPrices = (factKey: string): Readonly<Record<string, string>> =>
  /^gdp_per_capita/.test(factKey) ? FACTBOOK_PRICES.perPerson : /^gdp_ppp/.test(factKey) ? FACTBOOK_PRICES.total : {};

export const SERIES_WITH_BASIS: ReadonlyMap<string, SeriesBasis> = new Map(
  Object.entries(BASES).flatMap(([factKey, sources]) => Object.entries(sources).map(([sourceId, entry]) => [`${factKey}:${sourceId}`, entry] as const)),
);

/**
 * What a publisher's figure counts, or null when every publisher of the fact
 * counts the same way. One nobody has checked is "not stated", which matches
 * no other, so no gap is ever drawn from it. `sourceUrl` is the record's own:
 * the Factbook's real GDP is in the dollars its page names.
 */
export function seriesBasis(factKey: string, sourceId: string, sourceUrl: string | null = null): string | null {
  const sources = BASES[factKey];
  if (!sources) return null;
  const page = sourceId === "cia_factbook" ? /\/countries\/([a-z0-9-]+)/.exec(sourceUrl ?? "")?.[1] : undefined;
  return (page && factbookPrices(factKey)[page]) ?? sources[sourceId]?.basis ?? "what it counts is not stated";
}

/** Money is never printed without saying whose. */
export const isPriceBasis = (basis: string): boolean => /\bdollars\b/.test(basis);
