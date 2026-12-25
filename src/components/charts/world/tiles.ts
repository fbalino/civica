/**
 * One tile for one sovereign state. Placed by hand on a square grid:
 * neighbours stay neighbours, and size is dropped on purpose. Each row lists
 * ISO3 codes with their column. A test holds this list to the sovereign states
 * of the checked jurisdiction directory.
 */
const ROWS = [
  "ISL10 NOR13 SWE14 FIN15",
  "IRL10 GBR11 DNK13 EST15 LVA16 RUS18",
  "CAN1 NLD12 DEU13 POL14 LTU15 BLR16",
  "USA1 FRA11 BEL12 LUX13 CZE14 SVK15 UKR16 KAZ20",
  "MEX1 BHS4 AND11 CHE12 LIE13 AUT14 HUN15 MDA16 UZB20 KGZ21 MNG22 PRK23",
  "GTM1 BLZ2 CUB4 HTI5 DOM6 PRT9 ESP10 MCO11 ITA12 SVN13 HRV14 SRB15 ROU16 GEO18 TKM20 TJK21 CHN22 KOR23 JPN25",
  "SLV1 HND2 JAM4 KNA6 ATG7 SMR11 VAT12 BIH13 MNE14 MKD15 BGR16 TUR17 ARM18 AZE19 AFG20 PAK21 NPL22 BTN23",
  "NIC2 DMA7 MLT12 ALB14 GRC15 LBN17 SYR18 IRQ19 IRN20 IND22 BGD23 MMR24 LAO25 VNM26",
  "CRI2 LCA7 BRB8 CYP16 ISR17 JOR18 KWT19 BHR20 THA24 KHM25 PHL27",
  "PAN2 TTO5 GRD6 VCT7 MAR10 DZA11 TUN12 LBY13 EGY14 SAU18 QAT19 ARE20 LKA22 MYS24 BRN25",
  "COL3 VEN4 GUY5 SUR6 SEN9 MRT10 MLI11 NER12 TCD13 SDN14 ERI15 YEM18 OMN19 MDV21 SGP24 IDN25 PLW27",
  "ECU3 PER4 BRA5 CPV7 GMB8 GNB9 GIN10 BFA11 BEN12 NGA13 SSD14 ETH15 DJI16 TLS25 PNG26 FSM28",
  "CHL3 BOL4 PRY5 SLE8 LBR9 CIV10 GHA11 TGO12 CMR13 CAF14 UGA15 KEN16 SOM17 SLB27 NRU28 MHL29",
  "ARG4 URY5 GNQ12 COG13 COD14 RWA15 TZA16 SYC19 AUS25 VUT27 TUV28 KIR29",
  "STP11 GAB12 AGO13 ZMB14 BDI15 MWI16 COM18 FJI27 WSM28",
  "NAM13 BWA14 ZWE15 MOZ16 MDG18 MUS19 NZL26 TON28",
  "ZAF13 LSO14 SWZ15",
] as const;

export interface TilePlace {
  /** Both count from 1, as CSS grid lines do. */
  column: number;
  row: number;
}

const PLACES: ReadonlyMap<string, TilePlace> = new Map(
  ROWS.flatMap((line, i) => line.split(" ").map((entry) => [entry.slice(0, 3), { column: Number(entry.slice(3)), row: i + 1 }] as const)),
);

export const TILE_CODES: readonly string[] = [...PLACES.keys()];
export const tilePlace = (iso3: string): TilePlace | undefined => PLACES.get(iso3);
export const TILE_COLUMNS = Math.max(...[...PLACES.values()].map(({ column }) => column));

/** Blocks a phone shows one at a time. They follow the continent Civica stores for each country. */
export const TILE_REGIONS = [
  {
    id: "americas",
    label: "Americas",
    codes: "ATG BHS BLZ BRB CAN CRI CUB DMA DOM GRD GTM HND HTI JAM KNA LCA MEX NIC PAN SLV TTO USA VCT ARG BOL BRA CHL COL ECU GUY PER PRY SUR URY VEN".split(" "),
  },
  {
    id: "europe",
    label: "Europe",
    codes: "ALB AND AUT BEL BGR BIH BLR CHE CYP CZE DEU DNK ESP EST FIN FRA GBR GRC HRV HUN IRL ISL ITA LIE LTU LUX LVA MCO MDA MKD MLT MNE NLD NOR POL PRT ROU SMR SRB SVK SVN SWE UKR VAT".split(" "),
  },
  {
    id: "africa",
    label: "Africa",
    codes: "AGO BDI BEN BFA BWA CAF CIV CMR COD COG COM CPV DJI DZA EGY ERI ETH GAB GHA GIN GMB GNB GNQ KEN LBR LBY LSO MAR MDG MLI MOZ MRT MUS MWI NAM NER NGA RWA SDN SEN SLE SOM SSD STP SWZ SYC TCD TGO TUN TZA UGA ZAF ZMB ZWE".split(" "),
  },
  {
    id: "asia",
    label: "Asia",
    codes: "AFG ARE ARM AZE BGD BHR BRN BTN CHN GEO IDN IND IRN IRQ ISR JOR JPN KAZ KGZ KHM KOR KWT LAO LBN LKA MDV MMR MNG MYS NPL OMN PAK PHL PNG PRK QAT RUS SAU SGP SYR THA TJK TKM TLS TUR UZB VNM YEM".split(" "),
  },
  {
    id: "oceania",
    label: "Oceania",
    codes: "AUS FJI FSM KIR MHL NRU NZL PLW SLB TON TUV VUT WSM".split(" "),
  },
] as const;
type RegionId = (typeof TILE_REGIONS)[number]["id"];
export type TileRegion = "world" | RegionId;

const REGION_OF: ReadonlyMap<string, RegionId> = new Map(TILE_REGIONS.flatMap(({ id, codes }) => codes.map((iso3) => [iso3, id] as const)));
export const regionOf = (iso3: string): RegionId | undefined => REGION_OF.get(iso3);

/** The smallest block that holds these tiles. */
export function blockOf(codes: readonly string[]): { left: number; top: number; columns: number } {
  const places = codes.flatMap((iso3) => tilePlace(iso3) ?? []);
  if (places.length === 0) return { left: 1, top: 1, columns: TILE_COLUMNS };
  const columns = places.map(({ column }) => column);
  const left = Math.min(...columns);
  return { left, top: Math.min(...places.map(({ row }) => row)), columns: Math.max(...columns) - left + 1 };
}

/** Rows for a list set in columns, so that no heading is left alone at the foot of one. */
export function rowsFor(headings: readonly boolean[], columns: number): number {
  const least = Math.ceil(headings.length / columns);
  for (let rows = least; rows < least + 8; rows += 1) {
    if (!headings.some((heading, i) => heading && i % rows === rows - 1)) return rows;
  }
  return least;
}
