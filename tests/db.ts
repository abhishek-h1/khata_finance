import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { seedCategories } from "@/lib/db/seed";

let template: Promise<PGlite> | undefined;

async function makeTemplate(): Promise<PGlite> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedCategories(db as unknown as Db);
  return client;
}

/** A fresh in-memory Postgres with every migration and the starter categories. */
export async function testDb(): Promise<Db> {
  template ??= makeTemplate();
  const client = (await (await template).clone()) as PGlite;
  return drizzle(client, { schema }) as unknown as Db;
}
