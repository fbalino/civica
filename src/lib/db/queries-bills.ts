import { eq, desc } from "drizzle-orm";
import { db } from "./index";
import { getJurisdictionRow } from "./queries-jurisdictions";
import { bills } from "./schema";

/**
 * Phase H.1 — read the most recent bills for a country, ordered by
 * last-action date desc. The route at
 * `src/app/api/countries/[slug]/bills/route.ts` calls this and shapes
 * the result for the UI.
 */
export async function getBillsForJurisdiction(slug: string, limit = 10) {
  const jurisdiction = await getJurisdictionRow(slug);
  if (!jurisdiction) return null;

  const rows = await db
    .select()
    .from(bills)
    .where(eq(bills.jurisdictionId, jurisdiction.id))
    .orderBy(desc(bills.lastActionDate))
    .limit(limit);

  return {
    jurisdiction: {
      id: jurisdiction.id,
      name: jurisdiction.name,
      iso2: jurisdiction.iso2,
    },
    rows,
  };
}
