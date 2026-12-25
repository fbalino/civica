import { MeasureRows, type Measure } from "@/components/charts/distribution";
import { SourceDot } from "@/components/SourceDot";
import type { ValueFormat } from "@/lib/charts";
import type { GovernanceEvidenceRow } from "@/lib/ci/governance-evidence";
import { intervalFinding } from "@/lib/country/data-findings";
import type { IndicatorHistorySeries } from "@/lib/db/queries-indicators";
import { inSentence } from "@/lib/text/place-in-sentence";

/** Which measures are drawn, in this order, with the ends of each scale in its publisher's terms. */
const DRAWN: Readonly<Record<string, { publisher: string; /** Publisher and measure as they read in a sentence. */ said: readonly [publisher: string, measure: string]; lowMeans: string; highMeans: string; format?: ValueFormat; ticks: readonly number[] }>> = {
  "vdem:v2x_libdem": { publisher: "V-Dem", said: ["V-Dem", "the Liberal Democracy Index"], lowMeans: "least liberal-democratic", highMeans: "most", format: { digits: 3 }, ticks: [0, 1] },
  "worldbank_wgi:va.est": { publisher: "World Bank", said: ["The World Bank", "Voice and Accountability"], lowMeans: "weakest", highMeans: "strongest", format: { digits: 2 }, ticks: [-2.5, 2.5] },
  "worldbank_wgi:rl.est": { publisher: "World Bank", said: ["The World Bank", "the Rule of Law"], lowMeans: "weakest", highMeans: "strongest", format: { digits: 2 }, ticks: [-2.5, 2.5] },
  "transparency_intl:score": { publisher: "Transparency International", said: ["Transparency International", "the Corruption Perceptions Index"], lowMeans: "seen as highly corrupt", highMeans: "very clean", format: { maxDigits: 1 }, ticks: [0, 100] },
};

export interface EvidenceMeasuresProps {
  slug: string;
  countryName: string;
  year: number;
  rows: readonly GovernanceEvidenceRow[];
  /** For Freedom House's own 0 to 100 score, which the evidence release does not hold. */
  history: readonly IndicatorHistorySeries[] | null;
  /** This country's latest record from each source. */
  retrieved: (sourceId: string) => string | null;
}

/**
 * What each publisher says about the country for one year, on that publisher's
 * whole scale, with the range it gives around its own figure.
 */
export function EvidenceMeasures({ slug, countryName, year, rows, history, retrieved }: EvidenceMeasuresProps) {
  const place = inSentence(countryName);
  const own = { id: slug, label: countryName };
  const measures: Measure[] = rows.flatMap((row) => {
    const drawn = DRAWN[`${row.sourceId}:${row.indicatorId}`];
    if (!drawn) return [];
    const interval = row.uncertaintyLower !== null && row.uncertaintyUpper !== null ? { low: row.uncertaintyLower, high: row.uncertaintyUpper } : undefined;
    return [
      {
        id: `${row.sourceId}:${row.indicatorId}`,
        label: row.label,
        publisher: `${drawn.publisher}, ${year}`,
        provenance: <SourceDot source={row.sourceId} retrievedAt={row.lastSyncAt} />,
        scale: { low: row.nativeMin, high: row.nativeMax, lowMeans: drawn.lowMeans, highMeans: drawn.highMeans, format: drawn.format, ticks: drawn.ticks },
        estimates: [{ ...own, value: row.value, interval, absence: `the publisher has no value for ${year}` }],
      },
    ];
  });
  const freedom = history?.find(({ sourceId, indicator }) => sourceId === "freedom_house" && indicator === "fh_total_score");
  const score = freedom?.points.find((point) => point.year === year);
  if (freedom && score) {
    measures.push({
      id: "freedom_house:fh_total_score",
      label: "Freedom in the World score",
      publisher: `Freedom House, ${year}`,
      provenance: <SourceDot source="freedom_house" retrievedAt={retrieved("freedom_house")} />,
      scale: { low: freedom.nativeMin, high: freedom.nativeMax, lowMeans: "least free", highMeans: "most free", ticks: [0, 100] },
      estimates: [{ ...own, value: score.value }],
    });
  }
  const finding = intervalFinding(
    rows.flatMap((row) => {
      const drawn = DRAWN[`${row.sourceId}:${row.indicatorId}`];
      if (!drawn || row.value === null || row.uncertaintyLower === null || row.uncertaintyUpper === null) return [];
      return [{ publisher: drawn.said[0], measure: drawn.said[1], value: row.value, low: row.uncertaintyLower, high: row.uncertaintyUpper, digits: drawn.format?.digits }];
    }),
  );
  return (
    <MeasureRows
      beside
      title={finding ?? `What each publisher says about ${place} in ${year}`}
      description={
        <>
          <p>Each line is one publisher&rsquo;s whole scale. The dot is its figure for {place} in {year}, and the band is the range it gives around that figure.</p>
          <p>Civica does not average them, and agreement between them does not make them independent.</p>
        </>
      }
      intervalName="Publisher’s range"
      measures={measures}
      source="V-Dem Institute, World Bank Worldwide Governance Indicators, Transparency International, and Freedom House, each from the release named in the table below."
    />
  );
}
