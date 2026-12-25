import { PGlite } from "@electric-sql/pglite";

/**
 * Test-only factory for isolated databases that share one schema.
 *
 * Initialising PostgreSQL and running a schema is the slow part of a database
 * test. The first call does it once and keeps the resulting data directory as
 * bytes; every call then starts an independent database from those bytes, so
 * writes in one are never visible in another. The caller closes the database
 * it receives; the template itself leaves nothing open.
 */
export function pgliteTemplate(schemaSql: string): () => Promise<PGlite> {
  let template: Promise<Blob> | undefined;

  async function build(): Promise<Blob> {
    const database = await PGlite.create();
    try {
      await database.exec(schemaSql);
      return await database.dumpDataDir("none");
    } finally {
      await database.close();
    }
  }

  return async () => {
    template ??= build();
    return PGlite.create({ loadDataDir: await template });
  };
}
