import type { CountryElections, ElectionLine } from "@/lib/country/elections";
import type { ChamberContext, CompositionPartyRow } from "./composition";
import { factbookChamberLines } from "./factbook-chambers";

/** A chamber as every record of a country names it. */
interface Body {
  id: string;
  name: string;
  chamberType: string | null;
}

export interface ContextInput<Row extends CompositionPartyRow> {
  /** The legislative bodies of one country, in the record's own order. */
  bodies: readonly Body[];
  /** The Factbook's Government section, or the lines `factbookChamberLines` reads. */
  government: unknown;
  elections: Pick<CountryElections, "held" | "passed">;
  /** Stored results with a publisher: the seats parties won in one vote for one chamber. */
  results: readonly { bodyId: string; votedOn: string; parties: readonly Row[] }[];
}

/** What a country's other records say of each of its chambers. */
export function chamberContexts<Row extends CompositionPartyRow>({ bodies, government, elections, results }: ContextInput<Row>): Map<string, ChamberContext<Row>> {
  // The same two slots as `electionOutlook`.
  const lower = bodies.find(({ chamberType }) => chamberType === "lower") ?? bodies[0];
  const upper = bodies.find(({ chamberType, id }) => chamberType === "upper" && id !== lower?.id);
  return new Map(
    ([[lower, "lower"], [upper, "upper"]] as const).flatMap(([body, slot]) => {
      if (!body) return [];
      // A vote for the parliament that names no chamber fills the lower one.
      // `lapsed` is not among the votes due: the Factbook expected those before its own edition, and that
      // edition still describes the older chamber. Ukraine's of May 2025 was not held under martial law.
      const own = (lines: readonly ElectionLine[]) => lines.filter(({ office }) => office === slot || (office === null && slot === "lower")).map(({ date }) => date);
      const latest = results.filter(({ bodyId }) => bodyId === body.id).toSorted((a, b) => b.votedOn.localeCompare(a.votedOn))[0];
      return [[body.id, { ...factbookChamberLines(government, slot, body.name), held: own(elections.held), due: own(elections.passed), result: latest ?? null }] as const];
    }),
  );
}
