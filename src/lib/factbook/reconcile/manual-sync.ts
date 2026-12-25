/** Which country-fact syncs `npm run sync:factbook` can run, and their flags. */

type Db = typeof import("@/lib/db").db;

export type FactbookSyncOptions = Record<string, string | number | boolean>;

type FactbookSync = (
  db: Db,
  options: Record<string, unknown>,
) => Promise<object & { errors?: readonly string[] }>;

export interface FactbookSyncSource {
  id: string;
  label: string;
  /** Command-line flag -> option of the sync function. */
  flags: Readonly<Record<string, string>>;
  load: () => Promise<FactbookSync>;
}

export interface FactbookSyncRequest {
  source: FactbookSyncSource;
  options: FactbookSyncOptions;
}

const FACT = { fact: "factKey" } as const;
const NUMERIC_OPTIONS = new Set(["unVarId", "limitJurisdictions"]);

type OptionName<Sync> = Sync extends (db: Db, options?: infer Options) => unknown
  ? Extract<keyof NonNullable<Options>, string>
  : never;

function source<Sync>(
  id: string,
  label: string,
  flags: Readonly<Record<string, OptionName<Sync>>>,
  load: () => Promise<Sync>,
): FactbookSyncSource {
  return { id, label, flags, load: load as unknown as () => Promise<FactbookSync> };
}

export const FACTBOOK_SYNC_SOURCES: readonly FactbookSyncSource[] = [
  source("wdi", "World Bank WDI", { ...FACT, code: "wbCode" }, async () =>
    (await import("./sync-wdi")).syncWorldBankWdi),
  source("imf-weo", "IMF World Economic Outlook", { ...FACT, code: "weoCode" }, async () =>
    (await import("./sync-imf-weo")).syncImfWeo),
  source("un-data", "UN World Population Prospects", { ...FACT, vid: "unVarId" }, async () =>
    (await import("./sync-un-data")).syncUnData),
  source("who-gho", "WHO Global Health Observatory", { ...FACT, code: "whoCode" }, async () =>
    (await import("./sync-who-gho")).syncWhoGho),
  source("unesco-uis", "UNESCO UIS", { ...FACT, code: "uisCode" }, async () =>
    (await import("./sync-unesco-uis")).syncUnescoUis),
  source("undp-hdi", "UNDP Human Development Report", { ...FACT, code: "undpCode" }, async () =>
    (await import("./sync-undp-hdi")).syncUndpHdi),
  source("oecd-stat", "OECD", FACT, async () => (await import("./sync-oecd-stat")).syncOecdStat),
  source("fao-faostat", "FAO FAOSTAT", FACT, async () =>
    (await import("./sync-fao-faostat")).syncFaoFaostat),
  source("ilo-ilostat", "ILO ILOSTAT", { ...FACT, code: "iloCode" }, async () =>
    (await import("./sync-ilo-ilostat")).syncIloIlostat),
  source("eurostat", "Eurostat", { ...FACT, dataset: "dataset" }, async () =>
    (await import("./sync-eurostat")).syncEurostat),
  source("wto-stats", "WTO Stats", FACT, async () => (await import("./sync-wto-stats")).syncWtoStats),
  source("us-census", "US Census Bureau", FACT, async () =>
    (await import("./sync-us-census")).syncUsCensus),
  source("ons-uk", "ONS (United Kingdom)", { ...FACT, cdid: "cdid" }, async () =>
    (await import("./sync-ons-uk")).syncOnsUk),
  source("insee-fr", "INSEE (France)", { ...FACT, idbank: "idbank" }, async () =>
    (await import("./sync-insee-fr")).syncInseeFr),
  source("ibge-br", "IBGE (Brazil)", { ...FACT, table: "tableId" }, async () =>
    (await import("./sync-ibge-br")).syncIbgeBr),
  source("statcan-ca", "Statistics Canada", FACT, async () =>
    (await import("./sync-statcan-ca")).syncStatCanCa),
  source("stats-sa", "Stats SA (South Africa)", { ...FACT, pcode: "pCode" }, async () =>
    (await import("./sync-stats-sa")).syncStatsSa),
  source(
    "wikidata",
    "Wikidata",
    { ...FACT, jurisdiction: "jurisdictionSlug", limit: "limitJurisdictions" },
    async () => (await import("./wikidata-sync")).syncFactbookWikidata,
  ),
  source("wb-classifications", "World Bank regions and income groups", {}, async () =>
    (await import("./sync-classifications")).syncWorldBankClassifications),
  source("vdem-row", "V-Dem Regimes of the World", {}, async () =>
    (await import("./sync-classifications")).syncVdemRow),
  source("monarchy", "Monarchy status and government form", {}, async () =>
    (await import("./sync-classifications")).syncMonarchyAndGovernmentForm),
];

export const FACTBOOK_SYNC_USAGE = [
  "Usage: npm run sync:factbook -- <source> [--dry-run] [flags]",
  "",
  ...FACTBOOK_SYNC_SOURCES.map(
    ({ id, label, flags }) =>
      `  ${id.padEnd(20)}${label.padEnd(40)}${Object.keys(flags)
        .map((flag) => `--${flag}=`)
        .join(" ")}`.trimEnd(),
  ),
].join("\n");

/**
 * Reads the command line. An unknown flag is refused rather than ignored: a
 * mistyped `--dry-run` would otherwise write to the database.
 */
export function parseFactbookSyncArgs(
  args: readonly string[],
): FactbookSyncRequest | { problem: string } {
  const [id, ...flags] = args;
  const selected = FACTBOOK_SYNC_SOURCES.find((candidate) => candidate.id === id);
  if (!selected) return { problem: `Unknown source "${id}".` };

  const options: FactbookSyncOptions = { dryRun: false };
  for (const flag of flags) {
    if (flag === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    const [, name, value] = /^--([a-z]+)=(.+)$/.exec(flag) ?? [];
    const option = name && Object.hasOwn(selected.flags, name) ? selected.flags[name] : undefined;
    if (!option || !value) return { problem: `${selected.id} does not accept "${flag}".` };
    if (!NUMERIC_OPTIONS.has(option)) options[option] = value;
    else if (/^[1-9]\d*$/.test(value)) options[option] = Number(value);
    else return { problem: `--${name} needs a whole number, not "${value}".` };
  }
  return { source: selected, options };
}
