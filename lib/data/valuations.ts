import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { valuations } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import type { Paise } from "@/lib/domain/money";

export type Valuation = typeof valuations.$inferSelect;

/** Newest first. */
export async function listValuations(db: Db, accountId: string): Promise<Valuation[]> {
  return db.select().from(valuations).where(eq(valuations.accountId, accountId)).orderBy(desc(valuations.date));
}

/** One value for each date: saving the same date again replaces it. Signed: a loan is negative. */
export async function setValuation(db: Db, accountId: string, date: Day, value: Paise): Promise<void> {
  await db
    .insert(valuations)
    .values({ accountId, date, value })
    .onConflictDoUpdate({ target: [valuations.accountId, valuations.date], set: { value } });
}

export async function deleteValuation(db: Db, accountId: string, id: string): Promise<void> {
  await db.delete(valuations).where(and(eq(valuations.id, id), eq(valuations.accountId, accountId)));
}
