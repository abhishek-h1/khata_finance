import { and, desc, eq, gte, ilike, inArray, lte, ne, or } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { accounts, categories, transactions, transactionSplits } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { listAccounts } from "./accounts";

export type Transaction = typeof transactions.$inferSelect;
export type Split = typeof transactionSplits.$inferSelect;
export type SplitInput = { categoryId: string | null; amount: Paise };
export type TransactionInput = Pick<typeof transactions.$inferInsert, "accountId" | "date" | "amount" | "kind" | "merchant" | "note" | "oneTime"> & {
  splits: SplitInput[];
};

/** A change that breaks a money rule. The message is safe to show. */
export class TransactionError extends Error {}

/** Expenses and income need splits that add up, in categories of the same kind. Other kinds have none. */
async function checkSplits(db: Db, { kind, amount, splits }: TransactionInput) {
  if (kind !== "expense" && kind !== "income") {
    if (splits.length) throw new TransactionError("Transfers and adjustments have no categories.");
    return;
  }
  if (!splits.length || sum(splits.map((split) => split.amount)) !== amount) {
    throw new TransactionError("The parts must add up to the full amount.");
  }
  const ids = [...new Set(splits.flatMap((split) => split.categoryId ?? []))];
  if (!ids.length) return;
  const found = await db.select().from(categories).where(inArray(categories.id, ids));
  if (found.length !== ids.length || found.some((category) => !category.parentId || category.kind !== kind)) {
    throw new TransactionError(`Pick ${kind === "expense" ? "a spending" : "an income"} category.`);
  }
}

export async function createTransaction(db: Db, input: TransactionInput): Promise<string> {
  const { splits, ...values } = input;
  return db.transaction(async (tx) => {
    await checkSplits(tx, input);
    const [created] = await tx.insert(transactions).values(values).returning({ id: transactions.id });
    if (splits.length) await tx.insert(transactionSplits).values(splits.map((split) => ({ ...split, transactionId: created.id })));
    return created.id;
  });
}

export async function getTransaction(db: Db, id: string): Promise<(Transaction & { splits: Split[] }) | null> {
  const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
  if (!transaction) return null;
  const splits = await db.select().from(transactionSplits).where(eq(transactionSplits.transactionId, id));
  return { ...transaction, splits };
}

export type TransactionRow = Transaction & {
  accountName: string;
  splits: { categoryId: string | null; categoryName: string | null; amount: Paise }[];
  /** Account names on each side. Null when this is not a transfer. */
  transfer: { from: string; to: string } | null;
};

export type TransactionFilter = {
  from: Day;
  to: Day;
  accountId?: string;
  /** A main category includes all its subcategories. */
  categoryId?: string;
  search?: string;
  needsCategory?: boolean;
};

/** Transactions between two days, both included, newest first. */
export async function listTransactions(db: Db, filter: TransactionFilter): Promise<TransactionRow[]> {
  const like = filter.search && `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db
    .select({ transaction: transactions, accountName: accounts.name })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .where(
      and(
        gte(transactions.date, filter.from),
        lte(transactions.date, filter.to),
        filter.accountId ? eq(transactions.accountId, filter.accountId) : undefined,
        like ? or(ilike(transactions.merchant, like), ilike(transactions.note, like)) : undefined,
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
  if (!rows.length) return [];

  const splits = await db
    .select({
      transactionId: transactionSplits.transactionId,
      categoryId: transactionSplits.categoryId,
      categoryName: categories.name,
      parentId: categories.parentId,
      amount: transactionSplits.amount,
    })
    .from(transactionSplits)
    .leftJoin(categories, eq(transactionSplits.categoryId, categories.id))
    .where(inArray(transactionSplits.transactionId, rows.map((row) => row.transaction.id)));

  const transferIds = rows.flatMap((row) => row.transaction.transferId ?? []);
  const sides = transferIds.length
    ? await db
        .select({ transferId: transactions.transferId, amount: transactions.amount, name: accounts.name })
        .from(transactions)
        .innerJoin(accounts, eq(transactions.accountId, accounts.id))
        .where(inArray(transactions.transferId, transferIds))
    : [];
  const transferOf = (id: string | null) => {
    const mine = sides.filter((side) => side.transferId === id);
    if (!id || mine.length !== 2) return null;
    const [from, to] = [...mine].sort((a, b) => a.amount - b.amount);
    return { from: from.name, to: to.name };
  };

  return rows
    .map(({ transaction, accountName }) => ({
      ...transaction,
      accountName,
      splits: splits.filter((split) => split.transactionId === transaction.id),
      transfer: transferOf(transaction.transferId),
    }))
    .filter((row) => !filter.categoryId || row.splits.some((split) => split.categoryId === filter.categoryId || split.parentId === filter.categoryId))
    .filter((row) => !filter.needsCategory || row.splits.some((split) => split.categoryId === null));
}

/** The two sides of a transfer must change together, so neither can be changed alone. */
async function mustGetEditable(db: Db, id: string): Promise<Transaction> {
  const [transaction] = await db.select().from(transactions).where(eq(transactions.id, id));
  if (!transaction) throw new TransactionError("This transaction no longer exists.");
  if (transaction.transferId) throw new TransactionError("Edit the transfer instead.");
  return transaction;
}

export async function updateTransaction(db: Db, id: string, input: TransactionInput): Promise<void> {
  const { splits, ...values } = input;
  await db.transaction(async (tx) => {
    await mustGetEditable(tx, id);
    await checkSplits(tx, input);
    await tx.update(transactions).set(values).where(eq(transactions.id, id));
    await tx.delete(transactionSplits).where(eq(transactionSplits.transactionId, id));
    if (splits.length) await tx.insert(transactionSplits).values(splits.map((split) => ({ ...split, transactionId: id })));
  });
}

export async function deleteTransaction(db: Db, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await mustGetEditable(tx, id);
    await tx.delete(transactions).where(eq(transactions.id, id));
  });
}

/**
 * Adds one adjustment dated `on`, so the account is worth `real` (signed) at the end of that day.
 * Returns false when it already matches.
 */
export async function fixBalance(db: Db, accountId: string, real: Paise, on: Day): Promise<boolean> {
  return db.transaction(async (tx) => {
    const value = async () => (await listAccounts(tx, on, { archived: true })).find((account) => account.id === accountId)?.value;
    const current = await value();
    if (current === undefined) throw new TransactionError("This account no longer exists.");
    if (current === real) return false;
    await tx.insert(transactions).values({ accountId, date: on, amount: real - current, kind: "adjustment" });
    // An account that starts later, or has a value typed in for today, would ignore the adjustment.
    if ((await value()) !== real) throw new TransactionError("The balance can't be fixed today. Check the account's start date.");
    return true;
  });
}

export type RecentMerchant = { merchant: string; kind: "expense" | "income"; accountId: string; categoryId: string | null };

/** The latest different merchants, newest first, each with the category and account used last. */
export async function recentMerchants(db: Db, limit: number): Promise<RecentMerchant[]> {
  const rows = await db
    .select({ merchant: transactions.merchant, kind: transactions.kind, accountId: transactions.accountId, categoryId: transactionSplits.categoryId })
    .from(transactions)
    .innerJoin(transactionSplits, eq(transactionSplits.transactionId, transactions.id))
    .where(and(ne(transactions.merchant, ""), inArray(transactions.kind, ["expense", "income"])))
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(500);
  const latest = new Map<string, RecentMerchant>();
  for (const row of rows) {
    const key = row.merchant.toLowerCase();
    if (!latest.has(key)) latest.set(key, row as RecentMerchant);
  }
  return [...latest.values()].slice(0, limit);
}

/** The account of the most recently added expense or income. */
export async function lastUsedAccountId(db: Db): Promise<string | null> {
  const [row] = await db
    .select({ accountId: transactions.accountId })
    .from(transactions)
    .where(inArray(transactions.kind, ["expense", "income"]))
    .orderBy(desc(transactions.createdAt))
    .limit(1);
  return row?.accountId ?? null;
}
