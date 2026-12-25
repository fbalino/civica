import { SourceDot } from "@/components/SourceDot";
import { sourceLabel } from "@/lib/data/sources";
import type { LegislatureChamber } from "@/lib/legislatures/chamber-view";

/**
 * Who reported one chamber's party seats, printed under that chamber's chart.
 * Chambers of one country can come from different publishers, so a source is
 * never stated for a legislature as a whole. A withheld composition still
 * names the publisher of the rows left out. `named` starts the line with the
 * chamber, for a list of several.
 */
export function ChamberSource({ chamber, named = false }: { chamber: LegislatureChamber; named?: boolean }) {
  const { source, withheldReason } = chamber;
  if (!withheldReason && chamber.parties.length === 0) {
    return (
      <p className="factbook-legislature-source">
        {named ? `${chamber.name}: no party seats are recorded.` : "No party seats are recorded for this chamber."}
      </p>
    );
  }
  const rows = withheldReason ? "party rows left out" : "party seats";
  const subject = named ? `${chamber.name}, ${rows}` : `${rows[0].toUpperCase()}${rows.slice(1)}`;
  if (!source) {
    return (
      <p className="factbook-legislature-source">
        {subject}: source not recorded
      </p>
    );
  }
  const label = sourceLabel(source.id);
  return (
    <p className="factbook-legislature-source source-note">
      <SourceDot source={source.id} retrievedAt={source.retrievedAt} />
      <span>
        {subject}:{" "}
        {source.url ? (
          <a href={source.url} target="_blank" rel="noreferrer">
            {label}
          </a>
        ) : (
          label
        )}
      </span>
    </p>
  );
}

/** The same statement as one line, for the chart's data disclosure. */
export function chamberSourceLabel(chamber: LegislatureChamber): string {
  if (!chamber.withheldReason && chamber.parties.length === 0) {
    return `${chamber.name}: no party seats recorded`;
  }
  const source = chamber.source
    ? sourceLabel(chamber.source.id)
    : "source not recorded";
  return `${chamber.name} party seats: ${source}${chamber.withheldReason ? " (not shown)" : ""}`;
}
