import type { ReactNode } from "react";
import Link from "next/link";

import { CountrySection } from "@/components/country/CountrySection";
import { Disclosure } from "@/components/editorial/Disclosure";
import { SourceComparisonList } from "./figures";
import { SourceMark } from "@/components/sources/SourceMark";
import type { FactSourcePanel } from "@/lib/api/contract/fact-source-panel";
import { comparedPart } from "@/lib/factbook/reconcile/compared-panel";
import { bySpread } from "@/lib/factbook/reconcile/comparison-order";
import type { Cite } from "./notes";

/** The facts more than one publisher measures. These are the ones the page can compare. */
export function comparedPanels(panels: Iterable<FactSourcePanel>): FactSourcePanel[] {
  const { apart, same, other } = bySpread([...panels]);
  return [...apart, ...same, ...other];
}

export function differSection({ name, panels }: { name: string; panels: readonly FactSourcePanel[] }, cite: Cite): ReactNode {
  if (panels.length === 0) {
    return <CountrySection id="differ" title="Where sources differ" absent={<>For {name}, each fact Civica holds comes from one measurement, so there is nothing to compare.</>} />;
  }
  const { apart, same, other } = bySpread(panels.map(comparedPart));
  const rest = [...same, ...other];
  const gapMark = apart.length > 0 ? <SourceMark notes={cite("gap")} /> : undefined;
  return (
    <CountrySection
      id="differ"
      title="Where sources differ"
      more={<Link href="/country/methodology/reconciliation#how-civica-chooses">How Civica chooses</Link>}
      dek={
        <p>
          Multiple publishers report {panels.length === 1 ? "one figure" : `${panels.length} of the figures`} on this page, and{" "}
          {apart.length === 0 ? "none diverges for the same reference year." : `${apart.length === 1 ? "one diverges" : `${apart.length} diverge`} for the same reference year.`}
        </p>
      }
    >
      <SourceComparisonList panels={apart} gapMark={gapMark} />
      {rest.length === 0 ? null : apart.length === 0 ? (
        <SourceComparisonList panels={rest} />
      ) : (
        <Disclosure summary={same.length === 0 ? "Facts that cannot be compared for one year" : other.length === 0 ? "Facts on which the sources agree" : "Facts on which the sources agree, or that cannot be compared for one year"} meta={rest.length}>
          <SourceComparisonList panels={rest} />
        </Disclosure>
      )}
    </CountrySection>
  );
}
