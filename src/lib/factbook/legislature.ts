import { getChamberCompositions } from "@/lib/db/queries-chamber-composition";
import { getLegislativeBodies } from "@/lib/db/queries-government-bodies";
import {
  toLegislatureChamber,
  type LegislatureChamber,
} from "@/lib/legislatures/chamber-view";

export interface LegislatureData {
  /** Always present when data exists. Unicameral chambers go here. */
  lower: LegislatureChamber;
  /** Bicameral upper chamber, or null. */
  upper: LegislatureChamber | null;
}

/**
 * Chamber composition for one jurisdiction, under the shared
 * `chamber-composition/v1` rule. Election dates come from
 * `getLegislatureContext`.
 *
 * Returns `null` if the country has no legislative bodies (e.g. Vatican,
 * absolute monarchies with no legislature ingested); the parent should
 * hide the section entirely in that case.
 */
export async function getLegislatureForJurisdiction(
  jurisdictionId: string,
): Promise<LegislatureData | null> {
  const [bodies, compositions] = await Promise.all([
    getLegislativeBodies(jurisdictionId),
    getChamberCompositions(jurisdictionId),
  ]);

  if (bodies.length === 0) return null;

  const lowerBody = bodies.find((b) => b.chamberType === "lower") ?? bodies[0];
  const upperBody = bodies.find((b) => b.chamberType === "upper") ?? null;
  const chamber = (body: typeof lowerBody, slot: "lower" | "upper") =>
    toLegislatureChamber(body, compositions.get(body.id), slot);

  const lower = chamber(lowerBody, "lower");
  const upper = upperBody ? chamber(upperBody, "upper") : null;

  // Empty-state guard: if there are no parties AND no totalSeats, the
  // composition section would be a hollow shell. Treat as "no data".
  const isHollow = (c: LegislatureChamber) =>
    c.total === 0 && c.parties.length === 0;
  if (isHollow(lower) && (!upper || isHollow(upper))) return null;

  return { lower, upper };
}
