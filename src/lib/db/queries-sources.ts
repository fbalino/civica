import { eq } from "drizzle-orm";
import { db } from "./index";
import { sources } from "./schema";

export async function getSource(sourceId: string) {
  const results = await db
    .select()
    .from(sources)
    .where(eq(sources.id, sourceId))
    .limit(1);
  return results[0] ?? null;
}

export async function getAllSources() {
  return db.select().from(sources).orderBy(sources.name);
}
