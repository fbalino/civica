import { FactbookLegislatureChart } from "@/components/factbook/FactbookLegislatureChart";
import { CompareColumnHeader } from "./CompareColumnHeader";
import type { getLegislatureComposition } from "@/lib/db/queries-government";
import { ChamberSource } from "@/components/factbook/ChamberSource";
import { toLegislatureChamber } from "@/lib/legislatures/chamber-view";
import "@/components/factbook/legislature.css";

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

export function CompareChambers({ countries }: CompareChambersProps) {
  if (countries.length === 0) return null;

  const colCount = countries.length;

  return (
    <div
      className="compare-chambers-grid"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))`,
        gap: "var(--s-4)",
      }}
    >
      {countries.map((c) => {
        const lower = c.chambers.find(
          (b) => classifyChamber(b.body) === "lower" || classifyChamber(b.body) === "unicameral"
        ) ?? c.chambers[0];
        const upper = c.chambers.find(
          (b) => classifyChamber(b.body) === "upper"
        );

        const lowerChamber =
          lower && toLegislatureChamber(lower.body, lower.composition, "lower");
        const upperChamber =
          upper && toLegislatureChamber(upper.body, upper.composition, "upper");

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

            {lower && lowerChamber ? (
              <div className="compare-chamber-block">
                <div className="compare-chamber-eyebrow">
                  {classifyChamber(lower.body) === "unicameral"
                    ? "LEGISLATURE"
                    : "LOWER CHAMBER"}
                </div>
                <FactbookLegislatureChart
                  chamber={lowerChamber}
                  houseLabel={
                    classifyChamber(lower.body) === "unicameral"
                      ? "Legislature"
                      : "Lower house"
                  }
                  countryName={c.jurisdiction.name}
                />
                <ChamberSource chamber={lowerChamber} />
              </div>
            ) : (
              <div className="compare-chamber-placeholder">
                Chamber composition data not yet available
              </div>
            )}

            {upper && upperChamber && (
              <div className="compare-chamber-block">
                <div className="compare-chamber-eyebrow">UPPER CHAMBER</div>
                <FactbookLegislatureChart
                  chamber={upperChamber}
                  houseLabel="Upper house"
                  countryName={c.jurisdiction.name}
                />
                <ChamberSource chamber={upperChamber} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
