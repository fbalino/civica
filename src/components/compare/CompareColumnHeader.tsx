import type { CSSProperties, ReactNode } from "react";

import { CountryFlag } from "@/components/CountryFlag";
import type { Column } from "@/components/editorial/DataTable";
import type { ComparedPlace } from "@/lib/compare/compared";
import { needsEdge } from "@/lib/charts/palette";

/** One thing compared: its name and what it is for each country, in their order. */
export interface CompareRow {
  id: string;
  label: ReactNode;
  cells: readonly ReactNode[];
}

/**
 * The columns every table of the comparison shares: what is compared, then a
 * column for each country under its flag, name, and colour.
 */
export function compareColumns(countries: readonly ComparedPlace[], what: string): Column<CompareRow>[] {
  return [
    { id: "what", label: what, cell: (row) => row.label },
    ...countries.map(
      ({ slug, name, color }, index): Column<CompareRow> => ({
        id: slug,
        label: name,
        meta: <CompareKey color={color} />,
        cell: (row) => row.cells[index],
      }),
    ),
  ];
}

/** The line under a name, in the colour the country has in every figure of the page. */
function CompareKey({ color }: Pick<ComparedPlace, "color">) {
  return <span className="compare-key" data-edge={needsEdge(color) ? "" : undefined} style={{ "--chart-mark": color } as CSSProperties} />;
}

/** The name over a country's own figure, where a figure stands for each. */
export function CompareColumnHeader({ slug, name, iso2, color }: ComparedPlace) {
  return (
    <div className="compare-country">
      <a href={`/country/${slug}`}>
        <CountryFlag iso2={iso2} size={20} decorative /> {name}
      </a>
      <CompareKey color={color} />
    </div>
  );
}
