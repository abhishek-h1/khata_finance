// Loads a decrypted backup file into the new, empty database named by RESTORE_DATABASE_URL. See docs/BACKUP.md.
import { existsSync, readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { importAll, parseBackup } from "../lib/data/export";
import type { Db } from "../lib/db/index";
import * as schema from "../lib/db/schema";
import { sameDatabase } from "../lib/same-database";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const file = process.argv[2];
  if (!file || !existsSync(file)) throw new Error("Name the backup file, such as: npm run db:restore -- khata-backup.json");
  const url = process.env.RESTORE_DATABASE_URL;
  if (!url) throw new Error("Set RESTORE_DATABASE_URL in .env.local to a new, empty database first.");
  for (const live of [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED]) {
    if (live && sameDatabase(url, live)) throw new Error("RESTORE_DATABASE_URL is the same database as DATABASE_URL. Use a new, empty one.");
  }
  const backup = parseBackup(readFileSync(file, "utf8"));
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const target = drizzle(client, { schema });
    await migrate(target, { migrationsFolder: "drizzle" });
    const restored = await importAll(target as unknown as Db, backup);
    for (const [table, rows] of Object.entries(restored)) if (rows) console.log(`  ${table}: ${rows}`);
    console.log("Restored.");
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().then(() => process.exit(0)).catch((error) => {
  // The cause says what went wrong without printing your rows.
  console.error(error?.cause?.message ?? error?.message ?? error);
  process.exit(1);
});
