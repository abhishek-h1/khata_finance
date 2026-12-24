import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { goalEntries, goals } from "@/lib/db/schema";
import type { Day, Month } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { TransactionError } from "./transactions";

export type Goal = typeof goals.$inferSelect & { saved: Paise };

export async function listGoals(db: Db): Promise<Goal[]> {
  const [rows, entries] = await Promise.all([db.select().from(goals).orderBy(asc(goals.createdAt)), db.select().from(goalEntries)]);
  return rows.map((goal) => ({ ...goal, saved: sum(entries.filter((entry) => entry.goalId === goal.id).map((entry) => entry.amount)) }));
}

export async function createGoal(db: Db, input: { name: string; target: Paise; targetMonth: Month | null }): Promise<string> {
  const [goal] = await db.insert(goals).values(input).returning({ id: goals.id });
  return goal.id;
}

/** `amount` is signed: negative takes money back out. A goal never goes below zero. */
export async function addToGoal(db: Db, goalId: string, amount: Paise, date: Day): Promise<void> {
  await db.transaction(async (tx) => {
    const goal = (await listGoals(tx)).find((one) => one.id === goalId);
    if (!goal) throw new TransactionError("This goal no longer exists.");
    if (goal.saved + amount < 0) throw new TransactionError("That is more than you have set aside.");
    await tx.insert(goalEntries).values({ goalId, date, amount });
  });
}

export async function setGoalArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.update(goals).set({ archived }).where(eq(goals.id, id));
}
