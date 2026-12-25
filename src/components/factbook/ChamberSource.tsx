import { SourceDot } from "@/components/SourceDot";
import { writtenDate } from "@/lib/country/dates";
import { sourceLabel } from "@/lib/data/sources";
import { NO_PUBLISHER } from "@/lib/legislatures/composition";
import { seatSourceOf, type LegislatureChamber } from "@/lib/legislatures/chamber-view";

/** What the publisher named under a chamber gave: seats held, seats won in a vote, or rows left out. */
function rowsOf({ last, withheldReason }: LegislatureChamber): string {
  if (last) return last.covers === "after" ? `party seats after the vote of ${writtenDate(last.votedOn.slice(0, 7))}` : `seats won in ${writtenDate(last.votedOn.slice(0, 7))}`;
  return withheldReason ? "party rows left out" : "party seats";
}

/** Whether there is anybody to name: seats without a publisher are not shown, and their reason stands with the chamber. */
export const hasSeatRecord = (chamber: LegislatureChamber) => chamber.last != null || chamber.parties.length > 0 || (chamber.withheldReason !== null && chamber.withheldReason !== NO_PUBLISHER);

/**
 * Who reported one chamber's party seats, printed under that chamber's chart.
 * Chambers of one country can come from different publishers, so a source is
 * never stated for a legislature as a whole. A withheld composition still
 * names the publisher of the rows left out. `named` starts the line with the
 * chamber, for a list of several.
 */
export function ChamberSource({ chamber, named = false }: { chamber: LegislatureChamber; named?: boolean }) {
  const source = seatSourceOf(chamber);
  if (!source || !hasSeatRecord(chamber)) {
    return (
      <p className="factbook-legislature-source">
        {named ? `${chamber.name}: no party seats with a publisher are recorded.` : "No party seats with a publisher are recorded for this chamber."}
      </p>
    );
  }
  const rows = rowsOf(chamber);
  const subject = named ? `${chamber.name}, ${rows}` : `${rows[0].toUpperCase()}${rows.slice(1)}`;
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
