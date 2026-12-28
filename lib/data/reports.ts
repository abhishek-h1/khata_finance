import { eq } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { transactions, transactionSplits } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { listCategories } from "./categories";

export type CategoryTotal = { id: string; name: string; total: Paise };
export type SpendingReport = {
  total: Paise;
  needsCategory: Paise;
  categories: (CategoryTotal & { children: CategoryTotal[] })[];
};

/** Every split that counts as spending, read once per page. */
export const spendingSplits = cache(async (db: Db) =>
  db
    .select({
      categoryId: transactionSplits.categoryId,
      amount: transactionSplits.amount,
      date: transactions.date,
      oneTime: transactions.oneTime,
      accountId: transactions.accountId,
      recurringItemId: transactions.recurringItemId,
    })
    .from(transactionSplits)
    .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
    .where(eq(transactions.kind, "expense")),
);

/** Spending between two days, both included. Spending is negative, and refunds reduce it. */
export async function spendingByCategory(db: Db, { from, to }: { from: Day; to: Day }): Promise<SpendingReport> {
  const [all, mains] = await Promise.all([spendingSplits(db), listCategories(db, { archived: true })]);
  const splits = all.filter((split) => split.date >= from && split.date <= to);
  const totalOf = (categoryId: string | null) => sum(splits.filter((split) => split.categoryId === categoryId).map((split) => split.amount));
  const used = new Set(splits.map((split) => split.categoryId));

  const categories = mains
    .map((main) => {
      const children = main.children
        .filter((child) => used.has(child.id))
        .map((child) => ({ id: child.id, name: child.name, total: totalOf(child.id) }))
        .sort((a, b) => a.total - b.total);
      return { id: main.id, name: main.name, total: sum(children.map((child) => child.total)), children };
    })
    .filter((main) => main.children.length > 0)
    .sort((a, b) => a.total - b.total);

  return { total: sum(splits.map((split) => split.amount)), needsCategory: totalOf(null), categories };
}
