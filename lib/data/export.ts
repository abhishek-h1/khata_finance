import { asc, eq, getTableColumns, getTableName } from "drizzle-orm";
import { alias, type PgTable } from "drizzle-orm/pg-core";
import type { Db } from "../db/index";
import * as s from "../db/schema";
import { csvRupees, csvText } from "../domain/csv";
import { COPIED, fillEmpty } from "./copy";

const FORMAT = 1;

/** Devices signed up for reminders are left out: they have to sign up again anyway. */
export const NOT_EXPORTED: PgTable[] = [s.pushSubscriptions];
export const EXPORTED = COPIED.filter((table) => !NOT_EXPORTED.includes(table));

export type Backup = { app: "khata"; format: number; tables: Record<string, Record<string, unknown>[]> };

/** Everything except sign-ins, as it was at one moment. */
export async function exportAll(db: Db): Promise<Backup> {
  return db.transaction(
    async (tx) => {
      const tables: Backup["tables"] = {};
      for (const table of EXPORTED) tables[getTableName(table)] = await tx.select().from(table);
      return { app: "khata", format: FORMAT, tables };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** Reads a backup file. The messages never include anything from the file. */
export function parseBackup(text: string): Backup {
  let backup: Partial<Backup> | null;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error("This file is not a complete Khata backup. If it ends in .enc, decrypt it first.");
  }
  if (backup?.app !== "khata" || !backup.tables) throw new Error("This file is not a Khata backup.");
  if (backup.format !== FORMAT) throw new Error("This backup was made by a different version of Khata. Use the matching version to restore it.");
  const known = EXPORTED.map((table) => getTableName(table));
  if (Object.keys(backup.tables).some((name) => !known.includes(name))) throw new Error("This backup was made by a newer version of Khata. Update the project, then try again.");
  if (!Object.values(backup.tables).every(Array.isArray) || !backup.tables.settings || !backup.tables.accounts || !backup.tables.transactions) {
    throw new Error("This backup is incomplete.");
  }
  return backup as Backup;
}

/** Loads a backup into an empty database, replacing its starter categories. A table newer than the backup stays empty. */
export async function importAll(db: Db, backup: Backup): Promise<Record<string, number>> {
  return fillEmpty(db, EXPORTED, async (table) => {
    // JSON turns times into text, so turn them back.
    const times = Object.entries(getTableColumns(table)).filter(([, column]) => column.dataType === "date").map(([key]) => key);
    return (backup.tables[getTableName(table)] ?? []).map((row) => ({
      ...row,
      ...Object.fromEntries(times.filter((key) => typeof row[key] === "string").map((key) => [key, new Date(row[key] as string)])),
    }));
  });
}

/** One line for each part of a transaction, oldest first. Transfers and balance fixes have no category. */
export async function transactionsCsv(db: Db): Promise<string> {
  const main = alias(s.categories, "main");
  const rows = await db
    .select({
      date: s.transactions.date,
      account: s.accounts.name,
      merchant: s.transactions.merchant,
      main: main.name,
      sub: s.categories.name,
      part: s.transactionSplits.amount,
      amount: s.transactions.amount,
      kind: s.transactions.kind,
      note: s.transactions.note,
    })
    .from(s.transactions)
    .innerJoin(s.accounts, eq(s.transactions.accountId, s.accounts.id))
    .leftJoin(s.transactionSplits, eq(s.transactionSplits.transactionId, s.transactions.id))
    .leftJoin(s.categories, eq(s.transactionSplits.categoryId, s.categories.id))
    .leftJoin(main, eq(s.categories.parentId, main.id))
    .orderBy(asc(s.transactions.date), asc(s.transactions.createdAt), asc(s.transactions.id));
  const lines = rows.map((row) =>
    [row.date, csvText(row.account), csvText(row.merchant), csvText(row.main ?? ""), csvText(row.sub ?? ""), csvRupees(row.part ?? row.amount), row.kind, csvText(row.note)].join(","),
  );
  // The first character tells Excel the file is UTF-8.
  return `\uFEFF${["Date,Account,Merchant,Main category,Subcategory,Amount (rupees),Kind,Note", ...lines].join("\r\n")}\r\n`;
}
