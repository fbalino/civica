import { eq } from "drizzle-orm";
import { db } from "./index";
import { sources } from "./schema";
import { sharedRead } from "./shared-read";

export async function getSource(sourceId: string) {
  const results = await db
    .select()
    .from(sources)
    .where(eq(sources.id, sourceId))
    .limit(1);
  return results[0] ?? null;
}

/** The whole sources table. Pages rendered at the same time share one read. */
export const getAllSources = sharedRead(async () =>
  db.select().from(sources).orderBy(sources.name),
);
