import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import {
  createBoundedServerlessDbFetch,
  createServerlessDbTransport,
} from "./serverless";

/** The Civica Drizzle client type, shared so helpers (e.g. the live-read-only
 *  test client) can annotate against it without re-deriving the generic. */
export type CivicaDb = NeonHttpDatabase<typeof schema>;

let _db: NeonHttpDatabase<typeof schema> | null = null;
/** On the installed function itself: two copies of this module must not wrap each other's. */
const TRANSPORT = Symbol.for("civica.serverless-db.transport");

/**
 * Install the one HTTP transport for the Neon driver in this process:
 * `serverless.ts` limits how many requests are out at once, bounds each one,
 * and sends again only what the database refused before running anything.
 */
export function installServerlessDbTransport(): void {
  const fetchImpl = neonConfig.fetchFunction ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("A Fetch-compatible implementation is required for the Neon HTTP driver");
  }
  if (TRANSPORT in fetchImpl) return;
  neonConfig.fetchFunction = Object.assign(
    createServerlessDbTransport({ send: createBoundedServerlessDbFetch(fetchImpl) }),
    { [TRANSPORT]: true },
  );
}

/** Use this factory for every serverless HTTP Neon client, including raw SQL. */
export function createServerlessSql(databaseUrl: string) {
  installServerlessDbTransport();
  return neon(databaseUrl);
}

export function getDb() {
  if (!_db) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not set");
    }
    const sql = createServerlessSql(process.env.DATABASE_URL);
    _db = drizzle({ client: sql, schema });
  }
  return _db;
}

export const db = new Proxy({} as NeonHttpDatabase<typeof schema>, {
  get(_, prop) {
    return (getDb() as unknown as Record<string | symbol, unknown>)[prop];
  },
});
