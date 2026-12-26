import { cache } from "react";
import { asc, eq, isNotNull } from "drizzle-orm";
import { db } from "./index";
import type { StoredSystem } from "@/lib/elections/system-names";
import { governmentBodies } from "./schema";

/**
 * Every institution recorded for one country, read once per page render. The
 * function is async on purpose: a Drizzle query runs again each time it is
 * awaited, so a cached query is no saving, and a cached promise is.
 */
export const getGovernmentBodies = cache(async (jurisdictionId: string) =>
  db
    .select()
    .from(governmentBodies)
    .where(eq(governmentBodies.jurisdictionId, jurisdictionId))
    .orderBy(
      asc(governmentBodies.hierarchyLevel),
      asc(governmentBodies.name),
      asc(governmentBodies.id),
    ),
);

/** The legislative chambers among them. */
export async function getLegislativeBodies(jurisdictionId: string) {
  const bodies = await getGovernmentBodies(jurisdictionId);
  return bodies.filter((body) => body.branch === "legislative");
}

/** How every chamber on record is elected, in IPU Parline's two terms, by the chamber's id. */
export async function getStoredSystems(): Promise<Map<string, StoredSystem>> {
  const rows = await db
    .select({ id: governmentBodies.id, family: governmentBodies.electoralSystemFamily, subsystem: governmentBodies.electoralSubsystem })
    .from(governmentBodies)
    .where(isNotNull(governmentBodies.electoralSubsystem));
  return new Map(rows.map(({ id, ...system }) => [id, system]));
}
