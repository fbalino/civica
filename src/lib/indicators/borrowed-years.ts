/**
 * Years that a country's stored series borrows from another state.
 *
 * Civica reads V-Dem's Liberal Democracy Index in Our World in Data's copy.
 * That copy gives many of today's countries the values of the state they once
 * belonged to: South Sudan has Sudan's for 1900 to 2010 and Egypt's for 1821
 * to 1884. Those are not the country's own history, so no page, comparison,
 * or download prints them. V-Dem's own coding of the country begins, or goes
 * on, outside these years.
 *
 * The years are Our World in Data's own list of what it filled in:
 * https://github.com/owid/etl/blob/2f933f7337e5d0d8bee6f557d492a37dde8f4af7/etl/steps/data/garden/democracy/2026-03-17/vdem/vdem.countries_impute.yml
 * (MIT License). Checked against its published file on December 25, 2026:
 * inside every span each value equals the other state's. Belgium's rule for
 * 1789 and 1790 is left out, because there V-Dem has values of its own.
 */
const BORROWED: Readonly<Record<string, readonly (readonly [from: number, to: number])[]>> = {
  ARM: [[1918, 1989]],
  AZE: [[1813, 1989]],
  BEL: [[1796, 1829]],
  BGD: [[1789, 1970]],
  BGR: [[1789, 1877]],
  BIH: [[1789, 1878], [1919, 1991]],
  BLR: [[1795, 1989]],
  CZE: [[1789, 1917]],
  EST: [[1789, 1917], [1940, 1989]],
  FIN: [[1789, 1862]],
  GEO: [[1801, 1989]],
  GRC: [[1789, 1821]],
  HRV: [[1945, 1990]],
  IRL: [[1789, 1918]],
  IRQ: [[1789, 1919]],
  ISR: [[1789, 1919]],
  ITA: [[1815, 1860]],
  KAZ: [[1789, 1989]],
  KGZ: [[1876, 1989]],
  LAO: [[1789, 1892]],
  LTU: [[1795, 1917], [1940, 1989]],
  LVA: [[1789, 1919], [1940, 1989]],
  MDA: [[1789, 1919], [1940, 1989]],
  MKD: [[1789, 1990]],
  NLD: [[1811, 1812]],
  PAK: [[1839, 1946]],
  PRK: [[1789, 1910]],
  SAU: [[1819, 1821]],
  SDN: [[1821, 1884]],
  SRB: [[1789, 1833]],
  SSD: [[1821, 1884], [1900, 2010]],
  SVK: [[1789, 1992]],
  SVN: [[1804, 1988]],
  SYR: [[1789, 1917]],
  TJK: [[1868, 1989]],
  TKM: [[1886, 1989]],
  TWN: [[1789, 1894]],
  UKR: [[1946, 1989]],
  UZB: [[1865, 1911], [1921, 1989]],
  YEM: [[1851, 1917]],
};

export const COUNTRIES_WITH_BORROWED_YEARS: readonly string[] = Object.keys(BORROWED);

/** Whether the stored value of this series and year is another state's. */
export function isBorrowed({ sourceId, indicator, iso3, year }: { sourceId: string; indicator: string; iso3: string | null; year: number }): boolean {
  if (sourceId !== "vdem" || indicator !== "v2x_libdem" || !iso3) return false;
  return BORROWED[iso3.toUpperCase()]?.some(([from, to]) => year >= from && year <= to) ?? false;
}
