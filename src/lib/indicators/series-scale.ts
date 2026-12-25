/**
 * How each long publisher series is drawn: the publisher's full scale, what
 * its ends mean, and how many decimals the publisher prints. Keyed like the
 * catalogue in history-catalog.ts, which holds the definitions.
 */
export interface SeriesScale {
  range: readonly [low: number, high: number];
  ticks: readonly number[];
  ends: readonly [low: string, high: string];
  /** Completes a panel: "Higher means stronger rule of law". */
  reading: string;
  digits: number;
  /** What a reader must know before comparing two years. The catalogue has the same for the record. */
  note: string;
  /** Longest step in years between two values of a publisher that prints every second year. */
  cadence?: number;
}

const SERIES_SCALES: Readonly<Record<string, SeriesScale>> = {
  "vdem:v2x_libdem": {
    range: [0, 1],
    ticks: [0, 0.25, 0.5, 0.75, 1],
    ends: ["less liberal-democratic", "more liberal-democratic"],
    reading: "Higher means more liberal-democratic institutions",
    digits: 3,
    note: "All years come from one current release. V-Dem may revise earlier years in a later one.",
  },
  "worldbank_wgi:rl.est": {
    range: [-2.5, 2.5],
    ticks: [-2.5, 0, 2.5],
    ends: ["weaker", "stronger"],
    reading: "Higher means stronger rule of law",
    digits: 2,
    note: "Until 2002 the World Bank published every second year. Civica does not hold its margins for these years, so do not read the estimates as exact.",
    cadence: 2,
  },
  "undp_hdi:hdi": {
    range: [0, 1],
    ticks: [0, 0.25, 0.5, 0.75, 1],
    ends: ["lower human development", "higher human development"],
    reading: "Higher means longer lives, more schooling, and higher income",
    digits: 3,
    note: "All years come from one current release. UNDP works them out anew each time, so a later one can change them.",
  },
  "freedom_house:fh_total_score": {
    range: [0, 100],
    ticks: [0, 25, 50, 75, 100],
    ends: ["fewer rights", "more rights"],
    reading: "Higher means more political rights and civil liberties",
    digits: 0,
    note: "This is the total score from 0 to 100, not the older rating from 1 to 7.",
  },
  "transparency_intl:score": {
    range: [0, 100],
    ticks: [0, 25, 50, 75, 100],
    ends: ["more corruption seen", "less corruption seen"],
    reading: "Higher means less corruption seen in the public sector",
    digits: 0,
    note: "The series begins in 2012, when the method changed. Earlier scores cannot be compared with it.",
  },
};

export function seriesScale(sourceId: string, indicator: string): SeriesScale | null {
  return SERIES_SCALES[`${sourceId}:${indicator}`] ?? null;
}
