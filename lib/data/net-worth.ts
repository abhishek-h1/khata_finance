import { asc } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { netWorthSnapshots } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import { netWorth } from "@/lib/domain/net-worth";
import { listAccounts } from "./accounts";

export async function netWorthOn(db: Db, day: Day) {
  return netWorth((await listAccounts(db, day)).map((account) => account.value));
}

/** A record of what was known on the day. Only that day's row is ever written. */
export async function takeSnapshot(db: Db, day: Day): Promise<void> {
  const { assets, liabilities } = await netWorthOn(db, day);
  await db
    .insert(netWorthSnapshots)
    .values({ date: day, assets, liabilities })
    .onConflictDoUpdate({ target: netWorthSnapshots.date, set: { assets, liabilities } });
}

export async function netWorthHistory(db: Db) {
  return db.select().from(netWorthSnapshots).orderBy(asc(netWorthSnapshots.date));
}
