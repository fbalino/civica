/**
 * Names a reader knows a place by, where the stored name is not enough.
 *
 * This is the only list of corrected names. `readerName` applies it to a name
 * in hand and `readerNameColumn` (src/lib/db/reader-name.ts) to a query. The
 * stored row, the checked directory, and /api/v1 keep the stored name until
 * the record is repaired.
 */
export const CORRECTED_NAMES: Readonly<Record<string, string>> = {
  "the-dominican": "Dominican Republic",
};

export const readerName = (slug: string, stored: string): string => CORRECTED_NAMES[slug] ?? stored;

/** Other names a search answers to, by slug. Never printed. */
export const OTHER_NAMES: Readonly<Record<string, readonly string[]>> = {
  "brunei": ["Brunei Darussalam"],
  "burma": ["Myanmar"],
  "c-te-d-ivoire": ["Ivory Coast"],
  "cabo-verde": ["Cape Verde"],
  "congo-brazzaville": ["Republic of the Congo"],
  "czechia": ["Czech Republic"],
  "drc": ["Congo (Kinshasa)", "Democratic Republic of the Congo", "Zaire"],
  "eswatini": ["Swaziland"],
  "holy-see-vatican-city": ["Vatican City"],
  "kyrgyzstan": ["Kyrgyz Republic"],
  "laos": ["Lao PDR"],
  "micronesia": ["Federated States of Micronesia"],
  "netherlands": ["Holland"],
  "north-korea": ["DPRK", "Democratic People's Republic of Korea"],
  "north-macedonia": ["Macedonia"],
  "russia": ["Russian Federation"],
  "south-korea": ["Korea", "Republic of Korea"],
  "the-dominican": ["Dominican Republic"],
  "timor-leste": ["East Timor"],
  "turkey": ["Türkiye"],
  "united-arab-emirates": ["UAE", "Emirates"],
  "united-kingdom": ["UK", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  "united-states": ["US", "America", "United States of America"],
  "vietnam": ["Viet Nam"],
};
