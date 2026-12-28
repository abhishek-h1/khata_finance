import { count, getTableName } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db } from "../db/index";
import * as s from "../db/schema";

/** In the order they can be inserted, so that whatever a row points to is already there. */
export const COPIED: PgTable[] = [
  s.settings, s.accounts, s.categories, s.importBatches, s.transfers, s.recurringItems, s.transactions,
  s.transactionSplits, s.importChanges, s.importLayouts, s.categoryRules, s.cardStatements, s.budgets,
  s.scenarios, s.scenarioChanges, s.valuations, s.netWorthSnapshots, s.pushSubscriptions, s.remindersSent,
  s.goals, s.goalEntries,
];

/** A new database already has these, from setup. The copy replaces them. */
const STARTERS: PgTable[] = [s.settings, s.categories];

const size = async (db: Db, table: PgTable) => (await db.select({ rows: count() }).from(table))[0].rows;

/** Fills an empty database, table by table. All of it arrives, or none of it. */
export async function fillEmpty(target: Db, tables: PgTable[], rowsOf: (table: PgTable) => Promise<Record<string, unknown>[]>): Promise<Record<string, number>> {
  return target.transaction(async (tx) => {
    const to = tx as unknown as Db;
    for (const table of COPIED) {
      if (!STARTERS.includes(table) && (await size(to, table)) > 0) {
        throw new Error(`The database you are copying to already has data in "${getTableName(table)}". Nothing was copied.`);
      }
    }
    await to.delete(s.categories);
    await to.delete(s.settings);

    const copied: Record<string, number> = {};
    for (const table of tables) {
      const found = await rowsOf(table);
      // Main categories go before the subcategories that point to them.
      const rows = table === s.categories ? [...found.filter((row) => !row.parentId), ...found.filter((row) => row.parentId)] : found;
      for (let start = 0; start < rows.length; start += 500) await to.insert(table).values(rows.slice(start, start + 500));
      if ((await size(to, table)) !== rows.length) throw new Error(`"${getTableName(table)}" did not copy fully. Nothing was copied.`);
      copied[getTableName(table)] = rows.length;
    }
    return copied;
  });
}

/** Copies everything except sign-ins into an empty database. */
export async function copyData(source: Db, target: Db): Promise<Record<string, number>> {
  return fillEmpty(target, COPIED, (table) => source.select().from(table));
}
