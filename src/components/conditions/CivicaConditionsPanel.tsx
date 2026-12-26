import { IntentLink } from "@/components/IntentLink";

import { DataValueState } from "@/components/DataValueState";
import { ValueOriginNote } from "@/components/provenance/ValueOriginNote";
import {
  conditionsReleasePath,
  type ConditionsPublicCalculation,
  type ConditionsReleaseSlice,
} from "@/lib/conditions/public-release";
import { isFiled, yearInWords } from "@/lib/conditions/reader";
import { conditionsFigure } from "@/lib/conditions/unit-labels";
import { parseDataValueStatus } from "@/lib/data/value-state";
import { Tag } from "@/components/editorial/Tag";
import { Notice, EmptyState } from "@/components/editorial/Notice";

const DIMENSION_LABEL: Record<string, string> = {
  human_development: "Human development",
  peace_security: "Peace & security",
  economic_stability: "Economic stability",
};

const COMPONENT_LABEL: Record<string, string> = {
  hdi: "Human Development Index",
  global_peace_index: "Global Peace Index",
  inflation: "Inflation",
  unemployment: "Unemployment",
  gdp_growth: "GDP growth",
};

function formatNumber(value: number | null, maximumFractionDigits = 2) {
  return value === null
    ? null
    : new Intl.NumberFormat("en", { maximumFractionDigits }).format(value);
}

/**
 * The line under the publisher figures. A 0 to 100 position is a Civica calculation from
 * the publisher's figure, so it always carries the ValueOriginNote marker and
 * its formula (publisher-attribution/v1, CLM-020). The comparison view passes
 * `showCivicaPosition={false}` and shows only the publisher components.
 */
function CalculationPosition({
  calculation,
  showCivicaPosition,
}: {
  calculation: ConditionsPublicCalculation;
  showCivicaPosition: boolean;
}) {
  if (calculation.dimension === "economic_stability") {
    return (
      <p className="conditions-country-meta">
        Shown separately; Civica does not combine them.
      </p>
    );
  }
  if (calculation.normalizedScore === null) {
    return <p className="conditions-country-meta">No 0 to 100 position</p>;
  }
  if (!showCivicaPosition) return null;
  return (
    <p className="conditions-country-meta">
      {formatNumber(calculation.normalizedScore, 1)} / 100
      <ValueOriginNote
        origin={
          calculation.scoreOrigin ?? {
            kind: "civica_calculation",
            transformationId: "unregistered",
          }
        }
      />
    </p>
  );
}

function CountryConditionCard({
  calculation,
  showCivicaPosition,
}: {
  calculation: ConditionsPublicCalculation;
  showCivicaPosition: boolean;
}) {
  const source = calculation.scoreSourceName ?? calculation.scoreSourceId;
  return (
    <article className="conditions-country-card">
      <div className="conditions-country-card-head">
        <h3>{DIMENSION_LABEL[calculation.dimension]}</h3>
        <Tag tone={calculation.alignmentStatus === "aligned" ? "success" : "warning"}>
          {calculation.alignmentStatus === "aligned"
            ? "Aligned inputs"
            : calculation.alignmentStatus === "mixed_year_refused"
              ? "Mixed years refused"
              : "Component unavailable"}
        </Tag>
      </div>
      <ul className="conditions-country-components">
        {calculation.components.map((component) => {
          const value =
            component.nativeValue === null
              ? null
              : conditionsFigure(component.nativeValue, component.nativeUnit);
          return (
            <li key={component.componentId}>
              <strong>{COMPONENT_LABEL[component.componentId] ?? component.componentId}</strong>
              <DataValueState
                status={parseDataValueStatus(component.valueStatus)}
                reason={component.valueStatusReason}
              >
                {value === null ? (
                  "Not available"
                ) : (
                  <span>
                    <span className="conditions-country-figure">
                      {value.figure}
                    </span>
                    {value.qualifier ? ` ${value.qualifier}` : ""}
                  </span>
                )}
              </DataValueState>
              <span>
                {component.referenceYear === null
                  ? ""
                  : `${yearInWords(component)} · `}
                {component.sourceName ?? component.sourceId}
              </span>
            </li>
          );
        })}
      </ul>
      <CalculationPosition
        calculation={calculation}
        showCivicaPosition={showCivicaPosition}
      />
      <p className="conditions-country-meta">
        {calculation.referenceYear === null
          ? "No common reference year"
          : calculation.components.some(isFiled)
            ? `The release files this under ${calculation.referenceYear} and does not name the edition`
            : `Reference year ${calculation.referenceYear}`}
        {source ? ` · ${source}` : ""}
      </p>
    </article>
  );
}

export function CivicaConditionsPanel({
  jurisdictionId,
  release,
  releaseStatus = "available",
  showHeading = true,
  stacked = false,
  showCivicaPosition = true,
}: {
  jurisdictionId: string;
  release: ConditionsReleaseSlice | null;
  releaseStatus?: "available" | "unavailable";
  showHeading?: boolean;
  stacked?: boolean;
  /** False on the comparison view, which shows publisher components only. */
  showCivicaPosition?: boolean;
}) {
  const calculations = release?.calculations.filter(
    (calculation) => calculation.jurisdictionId === jurisdictionId,
  ) ?? [];
  const releaseHref = release
    ? conditionsReleasePath(release.release.releaseId)
    : "/civica-conditions";

  return (
    <div className="conditions-country-panel">
      {showHeading ? (
        <div className="conditions-country-heading">
          <div>
            <p className="conditions-country-eyebrow">Civica Conditions</p>
            <p className="conditions-country-intro">
              Separate source-native material indicators. They are not combined
              with governance or each other.
            </p>
          </div>
          <IntentLink className="conditions-country-link" href={releaseHref}>
            Explore release
          </IntentLink>
        </div>
      ) : null}
      {releaseStatus === "unavailable" ? (
        <Notice tone="warning">
          Conditions data is temporarily unavailable. Civica is not treating
          this as evidence that this country has no material indicators.
        </Notice>
      ) : release === null ? (
        <EmptyState title="No versioned Conditions release is available for this country yet." />
      ) : calculations.length === 0 ? (
        <EmptyState title="This release has no Conditions calculation for this country." />
      ) : (
        <div
          className={`conditions-country-grid${stacked ? " conditions-country-grid--stacked" : ""}`}
        >
          {calculations.map((calculation) => (
            <CountryConditionCard
              key={calculation.calculationKey}
              calculation={calculation}
              showCivicaPosition={showCivicaPosition}
            />
          ))}
        </div>
      )}
    </div>
  );
}
