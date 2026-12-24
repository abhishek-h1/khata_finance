import { asc, eq, lte } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { budgets, categories } from "@/lib/db/schema";
import { addDays, periodFor, type Day, type Month } from "@/lib/domain/dates";
import type { Paise } from "@/lib/domain/money";
import { spendingByCategory, type SpendingReport } from "./reports";
import { TransactionError } from "./transactions";

/** The limit in force in a month for each category that has one. */
export async function budgetsFor(db: Db, month: Month): Promise<Map<string, Paise>> {
  const rows = await db.select().from(budgets).where(lte(budgets.fromMonth, month)).orderBy(asc(budgets.fromMonth));
  const latest = new Map(rows.map((row) => [row.categoryId, row.amount]));
  // A limit of 0 means no budget.
  return new Map([...latest].filter(([, amount]) => amount > 0));
}

/** Applies from `month` onwards. Earlier months keep what they had. */
export async function setBudget(db: Db, categoryId: string, month: Month, amount: Paise): Promise<void> {
  if (amount < 0) throw new TransactionError("Enter an amount above zero.");
  const [category] = await db.select().from(categories).where(eq(categories.id, categoryId));
  if (category?.kind !== "expense") throw new TransactionError("Only spending categories can have a budget.");
  await db
    .insert(budgets)
    .values({ categoryId, fromMonth: month, amount })
    .onConflictDoUpdate({ target: [budgets.categoryId, budgets.fromMonth], set: { amount } });
}

export async function removeBudget(db: Db, categoryId: string, month: Month): Promise<void> {
  await setBudget(db, categoryId, month, 0);
}

/** Money spent in a main category or subcategory, as a positive number. */
export function spentIn(report: SpendingReport, categoryId: string): Paise {
  const found = report.categories.flatMap((main) => [main, ...main.children]).find((row) => row.id === categoryId);
  return Math.max(0, -(found?.total ?? 0));
}

/** Average spending of a category over the three periods before the one containing `day`. */
export async function recentAverage(db: Db, categoryId: string, day: Day, monthStartDay: number): Promise<Paise> {
  let period = periodFor(day, monthStartDay);
  let total = 0;
  for (let count = 0; count < 3; count += 1) {
    period = periodFor(addDays(period.start, -1), monthStartDay);
    total += spentIn(await spendingByCategory(db, { from: period.start, to: period.end }), categoryId);
  }
  return Math.round(total / 3);
}
