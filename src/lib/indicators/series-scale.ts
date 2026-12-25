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
  },
  "worldbank_wgi:rl.est": {
    range: [-2.5, 2.5],
    ticks: [-2.5, 0, 2.5],
    ends: ["weaker", "stronger"],
    reading: "Higher means stronger rule of law",
    digits: 2,
    cadence: 2,
  },
  "undp_hdi:hdi": {
    range: [0, 1],
    ticks: [0, 0.25, 0.5, 0.75, 1],
    ends: ["lower human development", "higher human development"],
    reading: "Higher means longer lives, more schooling, and higher income",
    digits: 3,
  },
  "freedom_house:fh_total_score": {
    range: [0, 100],
    ticks: [0, 25, 50, 75, 100],
    ends: ["fewer rights", "more rights"],
    reading: "Higher means more political rights and civil liberties",
    digits: 0,
  },
  "transparency_intl:score": {
    range: [0, 100],
    ticks: [0, 25, 50, 75, 100],
    ends: ["more corruption seen", "less corruption seen"],
    reading: "Higher means less corruption seen in the public sector",
    digits: 0,
  },
};

export function seriesScale(sourceId: string, indicator: string): SeriesScale | null {
  return SERIES_SCALES[`${sourceId}:${indicator}`] ?? null;
}
