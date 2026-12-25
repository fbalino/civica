import type { CSSProperties } from "react";

import { ChartArrival } from "@/components/charts";
import { round2 } from "@/lib/charts/measure";
import { CHART_CATEGORICAL } from "@/lib/charts";
import { at, type ItemAttributes } from "./item";

interface AgeBarsProps {
  /** Oldest first, as a population pyramid is read. */
  groups: readonly { name: string; /** Share of everyone, as printed. */ share: string; male: number; female: number; item?: ItemAttributes }[];
}

/** People by age: men to the left, women to the right, on one scale. */
export function AgeBars({ groups }: AgeBarsProps) {
  const most = Math.max(...groups.flatMap(({ male, female }) => [male, female]));
  // The longest number keeps its room beside the longest bar.
  const digits = most.toLocaleString("en-US").length;
  const width = (count: number) => ({ "--age-share": round2(count / most) }) as CSSProperties;
  return (
    <ChartArrival className="age-bars">
      <table style={{ "--age-men": CHART_CATEGORICAL[0], "--age-women": CHART_CATEGORICAL[3], "--age-count": `${digits}ch` } as CSSProperties}>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Age</span></th>
            <th scope="col">Men</th>
            <th scope="col">Women</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ name, share, male, female, item }, i) => (
            <tr key={name} {...item}>
              <th scope="row">{name}</th>
              <td data-side="men" style={width(male)}>
                <span className="age-bars__bar" data-enter="grow" data-from="end" style={at(i, groups.length)} aria-hidden="true" />
                <span>{male.toLocaleString("en-US")}</span>
              </td>
              <td data-side="women" style={width(female)}>
                <span className="age-bars__bar" data-enter="grow" style={at(i, groups.length)} aria-hidden="true" />
                <span>{female.toLocaleString("en-US")}</span>
              </td>
              <td>{share}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartArrival>
  );
}
