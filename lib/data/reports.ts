import { and, eq, gte, lte } from "drizzle-orm";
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

/** Spending between two days, both included. Spending is negative, and refunds reduce it. */
export async function spendingByCategory(db: Db, { from, to }: { from: Day; to: Day }): Promise<SpendingReport> {
  const [splits, mains] = await Promise.all([
    db
      .select({ categoryId: transactionSplits.categoryId, amount: transactionSplits.amount })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .where(and(eq(transactions.kind, "expense"), gte(transactions.date, from), lte(transactions.date, to))),
    listCategories(db, { archived: true }),
  ]);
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
