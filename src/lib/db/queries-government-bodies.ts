import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import { governmentBodies } from "./schema";

/** Every institution recorded for one country, read once per page render. */
export const getGovernmentBodies = cache((jurisdictionId: string) =>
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
