import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedCategories } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const store = globalThis as unknown as { khataDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const [{ default: postgres }, { drizzle }] = await Promise.all([import("postgres"), import("drizzle-orm/postgres-js")]);
    // `prepare: false` is needed for Neon's pooled connection string.
    return drizzle(postgres(url, { max: 3, prepare: false }), { schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set.");
  // No database configured: use a local file database so the app runs straight after `npm install`.
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const local = drizzle(new PGlite(path.join(process.cwd(), ".data")), { schema });
  await migrate(local, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const db = local as unknown as Db;
  await seedCategories(db);
  return db;
}

/** The shared database connection. */
export function getDb(): Promise<Db> {
  store.khataDb ??= connect().catch((error) => {
    store.khataDb = undefined;
    throw error;
  });
  return store.khataDb;
}
