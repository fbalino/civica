import { FactbookLegislatureChart } from "@/components/factbook/FactbookLegislatureChart";
import { CompareColumnHeader } from "./CompareColumnHeader";
import type { getLegislatureComposition } from "@/lib/db/queries";
import { SourceDot } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import { toLegislatureChamber } from "@/lib/legislatures/chamber-view";

type Composition = Awaited<ReturnType<typeof getLegislatureComposition>>;

export interface CompareChambersProps {
  countries: Array<{
    jurisdiction: { slug: string; name: string; iso2: string | null };
    chambers: Composition;
    seriesColor: string;
  }>;
}

function classifyChamber(
  body: Composition[number]["body"]
): "upper" | "lower" | "unicameral" | "other" {
  const name = (body.chamberType ?? "").toLowerCase();
  if (name === "upper" || name === "lower" || name === "unicameral") return name;
  return "other";
}

function ChamberProvenance({ entry }: { entry: Composition[number] }) {
  if (entry.composition?.status === "withheld") return null;
  const source = entry.composition?.parties.find((row) => row.sourceId);
  if (!source?.sourceId) {
    return (
      <p className="compare-chamber-provenance">
        No source-bound composition release is recorded for this chamber. This
        is a provenance gap, not evidence that the chamber has no seats.
      </p>
    );
  }
  const label = `${sourceLabel(source.sourceId)} composition release`;
  return (
    <p className="compare-chamber-provenance">
      <SourceDot
        source={source.sourceId}
        retrievedAt={source.sourceRetrievedAt?.toISOString() ?? null}
      />{" "}
      {source.sourceUrl ? (
        <a href={source.sourceUrl} target="_blank" rel="noreferrer">
          {label}
        </a>
      ) : (
        label
      )}
    </p>
  );
}

export function CompareChambers({ countries }: CompareChambersProps) {
  if (countries.length === 0) return null;

  const colCount = countries.length;

  return (
    <div
      className="compare-chambers-grid"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
        gap: 16,
      }}
    >
      {countries.map((c) => {
        const lower = c.chambers.find(
          (b) => classifyChamber(b.body) === "lower" || classifyChamber(b.body) === "unicameral"
        ) ?? c.chambers[0];
        const upper = c.chambers.find(
          (b) => classifyChamber(b.body) === "upper"
        );

        return (
          <div
            key={c.jurisdiction.slug}
            className="compare-chamber-col"
          >
            <CompareColumnHeader
              slug={c.jurisdiction.slug}
              name={c.jurisdiction.name}
              iso2={c.jurisdiction.iso2}
              seriesColor={c.seriesColor}
            />

            {lower ? (
              <div className="compare-chamber-block">
                <div className="compare-chamber-eyebrow">
                  {classifyChamber(lower.body) === "unicameral"
                    ? "LEGISLATURE"
                    : "LOWER CHAMBER"}
                </div>
                <FactbookLegislatureChart
                  chamber={toLegislatureChamber(lower.body, lower.composition, "lower")}
                  houseLabel={
                    classifyChamber(lower.body) === "unicameral"
                      ? "Legislature"
                      : "Lower house"
                  }
                  countryName={c.jurisdiction.name}
                />
                <ChamberProvenance entry={lower} />
              </div>
            ) : (
              <div className="compare-chamber-placeholder">
                Chamber composition data not yet available
              </div>
            )}

            {upper && (
              <div className="compare-chamber-block">
                <div className="compare-chamber-eyebrow">UPPER CHAMBER</div>
                <FactbookLegislatureChart
                  chamber={toLegislatureChamber(upper.body, upper.composition, "upper")}
                  houseLabel="Upper house"
                  countryName={c.jurisdiction.name}
                />
                <ChamberProvenance entry={upper} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
