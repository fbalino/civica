import type { ReactNode } from "react";

import { CHART_SEQUENTIAL, REGIME_CLASSES } from "@/lib/charts/palette";
import { WORLD_BANK_INCOME_GROUP_META } from "@/lib/peer-grouping/lens-metadata";

export interface MapClass {
  /** The value as the publisher writes it. */
  key: string;
  label: string;
  color: string;
  /** Sets the class apart by shape as well as colour, where the publisher's own names fall into two kinds. */
  round?: boolean;
}

/** One way to colour the map: a publisher's classes, never a score of Civica's. */
export interface MapLayer {
  id: string;
  /** Short name for the switch and the table, with the publisher in it. */
  label: string;
  /** What the classes are, in the readout: "Regime", "Income group". */
  subject: string;
  classes: readonly MapClass[];
  /** Class key by ISO3 code. A country that is absent, or whose value is not one of the classes, has no data. */
  values: Readonly<Record<string, string | null | undefined>>;
  /** Default "No data". */
  missingLabel?: string;
  /** Publisher, release and terms, for the figure's source line. */
  source: ReactNode;
  /** What this layer shows, for a map that offers several: the figure's title and explanation while it is on. */
  finding?: { title: string; about: ReactNode };
}

type LayerData = Pick<MapLayer, "values" | "source" | "finding">;

/**
 * V-Dem Regimes of the World. The four hues name classes and rank nothing. The
 * two classes V-Dem calls democracies are round where a mark has a shape.
 */
export const regimeLayer = (data: LayerData): MapLayer => ({
  id: "regime",
  label: "Regime, V-Dem",
  subject: "Regime",
  classes: REGIME_CLASSES.map((each) => ({ ...each, round: /democracy$/i.test(each.key) })),
  missingLabel: "No class on record",
  ...data,
});

/** World Bank income groups, in the order the Bank publishes them. */
export const incomeLayer = (data: LayerData): MapLayer => ({
  id: "income",
  label: "Income, World Bank",
  subject: "Income group",
  classes: Object.entries(WORLD_BANK_INCOME_GROUP_META)
    .sort(([, a], [, b]) => a.order - b.order)
    .map(([key, { label }], i) => ({ key, label, color: CHART_SEQUENTIAL[i] })),
  missingLabel: "Not classified",
  ...data,
});
