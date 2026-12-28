// Writes a full backup of DATABASE_URL to standard output, to be encrypted straight away. Used by the weekly GitHub job.
// `--check` instead reads a backup from standard input and says only whether it is complete.
import { text } from "node:stream/consumers";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { exportAll, parseBackup } from "../lib/data/export";
import type { Db } from "../lib/db/index";
import * as schema from "../lib/db/schema";

async function main() {
  if (process.argv.includes("--check")) {
    parseBackup(await text(process.stdin));
    console.log("The backup opens and is complete.");
    return;
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    const backup = JSON.stringify(await exportAll(drizzle(client, { schema }) as unknown as Db));
    parseBackup(backup);
    await new Promise<void>((resolve, reject) => process.stdout.write(backup, (error) => (error ? reject(error) : resolve())));
  } finally {
    await client.end({ timeout: 5 });
  }
}

main().then(() => process.exit(0)).catch((error) => {
  // The cause says what went wrong without printing rows or the address.
  console.error(error?.cause?.code ?? error?.code ?? (error?.cause ? "The database refused the request." : error?.message));
  process.exit(1);
});
