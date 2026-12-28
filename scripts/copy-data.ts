// Copies the local .data database into the empty database named by DATABASE_URL. The local data is only read.
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as local } from "drizzle-orm/pglite";
import { migrate as migrateLocal } from "drizzle-orm/pglite/migrator";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { copyData } from "../lib/data/copy";
import type { Db } from "../lib/db/index";
import * as schema from "../lib/db/schema";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL_UNPOOLED in .env.local to the online database first.");
  if (!existsSync(".data")) throw new Error("There is no local .data folder to copy. Run this from the project folder.");

  // Work on a throwaway copy, so the real local database is never opened or changed.
  const folder = mkdtempSync(path.join(tmpdir(), "khata-copy-"));
  const client = postgres(url, { max: 1, onnotice: () => {} });
  let files: PGlite | undefined;
  try {
    cpSync(".data", folder, { recursive: true });
    rmSync(path.join(folder, "postmaster.pid"), { force: true });
    files = new PGlite(folder);
    const source = local(files, { schema });
    await migrateLocal(source, { migrationsFolder: "drizzle" });
    const target = drizzle(client, { schema });
    await migrate(target, { migrationsFolder: "drizzle" });
    console.log(`Copying to ${new URL(url).hostname} ...`);
    const copied = await copyData(source as unknown as Db, target as unknown as Db);
    for (const [table, rows] of Object.entries(copied)) if (rows) console.log(`  ${table}: ${rows}`);
    console.log("Done. Your data is online.");
  } finally {
    await client.end({ timeout: 5 });
    // Close both databases, then leave: the command must not sit waiting on either.
    await files?.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

main().then(() => process.exit(0)).catch((error) => {
  // The cause says what went wrong without printing your rows.
  console.error(error?.cause?.message ?? error?.message ?? error);
  process.exit(1);
});
