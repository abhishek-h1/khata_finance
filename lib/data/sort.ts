import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { categories, transactions, transactionSplits } from "@/lib/db/schema";
import { MIN_PATTERN, shortName, suggestPattern } from "@/lib/domain/merchant";
import { sum, type Paise } from "@/lib/domain/money";
import { createRule } from "./rules";
import { TransactionError } from "./transactions";
import { convertToTransfer } from "./transfers";

type Kind = "expense" | "income";
export type Group = { key: string; kind: Kind; name: string; count: number; total: Paise };

/** Lines with the same name in them belong together. */
const keyOf = (merchant: string) => suggestPattern(merchant) || merchant.trim().toLowerCase();

async function open(db: Db) {
  const rows = await db
    .select({
      id: transactionSplits.id,
      amount: transactionSplits.amount,
      merchant: transactions.merchant,
      kind: transactions.kind,
      transactionId: transactions.id,
      full: transactions.amount,
      accountId: transactions.accountId,
    })
    .from(transactionSplits)
    .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
    .where(and(isNull(transactionSplits.categoryId), inArray(transactions.kind, ["expense", "income"])));
  return rows.map((row) => ({ ...row, kind: row.kind as Kind, key: keyOf(row.merchant) }));
}

/** Entries with no category, grouped by who was paid, biggest group first. Entries with no name can't be grouped. */
export async function uncategorised(db: Db): Promise<{ groups: Group[]; unnamed: number }> {
  const rows = await open(db);
  const groups = new Map<string, Group>();
  for (const row of rows.filter((one) => one.key)) {
    const id = `${row.kind} ${row.key}`;
    const group = groups.get(id) ?? { key: row.key, kind: row.kind, name: shortName(row.merchant), count: 0, total: 0 };
    groups.set(id, { ...group, count: group.count + 1, total: sum([group.total, row.amount]) });
  }
  return {
    groups: [...groups.values()].sort((a, b) => b.count - a.count || Math.abs(b.total) - Math.abs(a.total)),
    unnamed: rows.filter((row) => !row.key).length,
  };
}

/** Gives every entry in a group one category. With `remember`, future imports get it too. */
export async function categoriseGroup(db: Db, input: { key: string; kind: Kind; categoryId: string; remember: boolean }): Promise<number> {
  return db.transaction(async (tx) => {
    const [category] = await tx.select().from(categories).where(eq(categories.id, input.categoryId));
    if (!category?.parentId || category.kind !== input.kind) {
      throw new TransactionError(`Pick ${input.kind === "expense" ? "a spending" : "an income"} category.`);
    }
    const ids = (await open(tx)).filter((row) => row.kind === input.kind && row.key === input.key).map((row) => row.id);
    if (!ids.length) return 0;
    await tx.update(transactionSplits).set({ categoryId: category.id }).where(inArray(transactionSplits.id, ids));
    // A rule needs a name the bank line really contains.
    const pattern = input.key.length >= MIN_PATTERN && input.key.length <= 100;
    if (input.remember && pattern) await createRule(tx, { pattern: input.key, categoryId: category.id });
    return ids.length;
  });
}

/**
 * Turns every payment in a group into a transfer to one account, such as a year of SIPs.
 * Refunds, split entries and entries already on that account are left as they are.
 */
export async function transferGroup(db: Db, input: { key: string; toAccountId: string; categoryId: string | null }): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = (await open(tx)).filter(
      (row) => row.kind === "expense" && row.key === input.key && row.amount < 0 && row.amount === row.full && row.accountId !== input.toAccountId,
    );
    if (!rows.length) throw new TransactionError("None of these can be moved to that account.");
    for (const row of rows) await convertToTransfer(tx, row.transactionId, input.toAccountId, input.categoryId);
    return rows.length;
  });
}
