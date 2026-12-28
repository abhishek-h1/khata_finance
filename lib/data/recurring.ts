import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { accounts, categories, recurringItems, transactions, transactionSplits } from "@/lib/db/schema";
import { addDays, type Day } from "@/lib/domain/dates";
import type { Paise } from "@/lib/domain/money";
import { dueDates, nearAmount, pairDue, RECORD_WINDOW_DAYS, recordWindow } from "@/lib/domain/recurring";
import { movementRows } from "./accounts";
import { createTransaction, TransactionError, type Transaction } from "./transactions";
import { convertToTransfer, createTransfer } from "./transfers";

export type RecurringItem = typeof recurringItems.$inferSelect;
export type RecurringInput = Omit<typeof recurringItems.$inferInsert, "id" | "active">;
export type Upcoming = { item: RecurringItem; dueDate: Day; recorded: boolean };

export const listRecurring = cache(async (db: Db): Promise<RecurringItem[]> => db.select().from(recurringItems).orderBy(asc(recurringItems.name)));

export async function getRecurring(db: Db, id: string): Promise<RecurringItem | null> {
  const [item] = await db.select().from(recurringItems).where(eq(recurringItems.id, id));
  return item ?? null;
}

/** Checks that the accounts and category fit the type, and drops what the type does not use. */
async function checked(db: Db, input: RecurringInput): Promise<RecurringInput> {
  const toAccountId = input.kind === "transfer" ? (input.toAccountId ?? null) : null;
  if (input.kind === "transfer" && (!toAccountId || toAccountId === input.accountId)) throw new TransactionError("Pick two different accounts.");
  const ids = [input.accountId, ...(toAccountId ? [toAccountId] : [])];
  const found = await db.select().from(accounts).where(inArray(accounts.id, ids));
  if (found.length !== ids.length) throw new TransactionError("Pick an account that exists.");
  if (input.kind !== "transfer" && ["investment", "loan"].includes(found[0].kind)) {
    throw new TransactionError("Pick a bank, card, cash or wallet account.");
  }

  const investing = found.find((account) => account.id === toAccountId)?.kind === "investment";
  const wanted = input.kind === "transfer" ? (investing ? "investment" : null) : input.kind;
  const categoryId = wanted ? (input.categoryId ?? null) : null;
  if (categoryId) {
    const [category] = await db.select().from(categories).where(eq(categories.id, categoryId));
    if (!category?.parentId || category.kind !== wanted) throw new TransactionError("Pick a category that fits the type.");
  }
  return { ...input, toAccountId, categoryId };
}

export async function createRecurring(db: Db, input: RecurringInput): Promise<string> {
  const [created] = await db.insert(recurringItems).values(await checked(db, input)).returning({ id: recurringItems.id });
  return created.id;
}

export async function updateRecurring(db: Db, id: string, input: RecurringInput): Promise<void> {
  await db.update(recurringItems).set(await checked(db, input)).where(eq(recurringItems.id, id));
}

/** Items are paused, never deleted, so what was recorded keeps its link. */
export async function setRecurringActive(db: Db, id: string, active: boolean): Promise<void> {
  await db.update(recurringItems).set({ active }).where(eq(recurringItems.id, id));
}

async function recordedDates(db: Db, itemIds: string[], from: Day, to: Day) {
  return db
    .select({ itemId: transactions.recurringItemId, date: transactions.date })
    .from(transactions)
    .where(and(inArray(transactions.recurringItemId, itemIds), gte(transactions.date, from), lte(transactions.date, to)));
}

/** Every due date of every active item in the range, in date order. */
export async function upcoming(db: Db, from: Day, to: Day): Promise<Upcoming[]> {
  const [all, movements] = await Promise.all([listRecurring(db), movementRows(db)]);
  const items = all.filter((item) => item.active);
  const recorded = movements.filter((row) => row.recurringItemId);
  return items
    .flatMap((item) =>
      dueDates(item, from, to).map((dueDate) => {
        const window = recordWindow(dueDate);
        return { item, dueDate, recorded: recorded.some((row) => row.recurringItemId === item.id && row.date >= window.from && row.date <= window.to) };
      }),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** What the item does to its own account. */
export const usualAmount = (item: RecurringItem): Paise => (item.kind === "transfer" ? -Math.abs(item.amount) : item.amount);

/** The item, when `date` can stand for `dueDate` and nothing else does yet. */
async function openItem(db: Db, itemId: string, dueDate: Day, date: Day): Promise<RecurringItem> {
  const item = await getRecurring(db, itemId);
  if (!item?.active || !dueDates(item, dueDate, dueDate).length) throw new TransactionError("This payment is no longer due.");
  const window = recordWindow(dueDate);
  if (date < window.from || date > window.to) {
    throw new TransactionError("Pick a date within 10 days of the due date, or add it as a normal transaction.");
  }
  if ((await recordedDates(db, [itemId], window.from, window.to)).length) throw new TransactionError("This one is already recorded.");
  return item;
}

export type LooksPaid = { item: RecurringItem; dueDate: Day; entry: Pick<Transaction, "id" | "date" | "amount" | "merchant" | "note"> };

/** Due dates in the range that are not recorded, each with an entry that is probably its payment. */
export async function looksPaid(db: Db, from: Day, to: Day): Promise<LooksPaid[]> {
  const open = (await upcoming(db, from, to)).filter((row) => !row.recorded);
  if (!open.length) return [];
  const rows = await db
    .select()
    .from(transactions)
    .where(
      and(
        isNull(transactions.recurringItemId), inArray(transactions.kind, ["expense", "income", "transfer"]),
        gte(transactions.date, addDays(from, -RECORD_WINDOW_DAYS)), lte(transactions.date, addDays(to, RECORD_WINDOW_DAYS)),
      ),
    );
  const dues = open.map(({ item, dueDate }) => ({ amount: usualAmount(item), dueDate }));
  const pairs = pairDue(dues, rows, (due, entry) => {
    const { item } = open[due];
    const row = rows[entry];
    if (row.accountId !== item.accountId || row.amount < 0 !== dues[due].amount < 0) return false;
    // A move to the same account is the payment whatever its amount, as card bills change every month.
    if (row.kind === "transfer") return rows.some((other) => other.transferId === row.transferId && other.id !== row.id && other.accountId === item.toAccountId);
    return row.kind === (item.kind === "transfer" ? "expense" : item.kind) && nearAmount(dues[due].amount, row.amount);
  });
  return pairs.map(({ due, entry }) => ({ ...open[due], entry: rows[entry] })).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Marks an entry that already exists as the payment for one due date. A SIP becomes a transfer. */
export async function linkRecurring(db: Db, itemId: string, dueDate: Day, transactionId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(transactions).where(eq(transactions.id, transactionId));
    if (!row) throw new TransactionError("This transaction no longer exists.");
    const item = await openItem(tx, itemId, dueDate, row.date);
    const fits = row.accountId === item.accountId && row.amount < 0 === usualAmount(item) < 0 && row.kind !== "adjustment";
    if (!fits || row.recurringItemId || (item.kind !== "transfer" && row.kind !== item.kind)) throw new TransactionError("This entry does not fit that payment.");
    if (item.kind === "transfer" && !row.transferId) await convertToTransfer(tx, row.id, item.toAccountId!, item.categoryId);
    await tx.update(transactions).set({ recurringItemId: item.id }).where(eq(transactions.id, row.id));
    // A category the person already chose is kept.
    if (item.categoryId) {
      await tx.update(transactionSplits).set({ categoryId: item.categoryId }).where(and(eq(transactionSplits.transactionId, row.id), isNull(transactionSplits.categoryId)));
    }
  });
}

/** Creates the transaction or transfer for one due date. `amount` is positive. */
export async function recordRecurring(db: Db, itemId: string, dueDate: Day, { amount, date }: { amount: Paise; date: Day }): Promise<void> {
  if (amount <= 0) throw new TransactionError("Enter an amount above zero.");
  await db.transaction(async (tx) => {
    const item = await openItem(tx, itemId, dueDate, date);
    const link = { source: "recurring" as const, recurringItemId: item.id };
    if (item.kind === "transfer") {
      const transferId = await createTransfer(tx, {
        fromAccountId: item.accountId, toAccountId: item.toAccountId!, amount, date, note: item.name, categoryId: item.categoryId,
      });
      await tx.update(transactions).set({ source: "recurring" }).where(eq(transactions.transferId, transferId));
      await tx.update(transactions).set(link).where(and(eq(transactions.transferId, transferId), eq(transactions.accountId, item.accountId)));
      return;
    }
    const signed = item.amount < 0 ? -amount : amount;
    const id = await createTransaction(tx, {
      accountId: item.accountId, date, amount: signed, kind: item.kind, merchant: item.name, note: "", oneTime: false,
      splits: [{ categoryId: item.categoryId, amount: signed }],
    });
    await tx.update(transactions).set(link).where(eq(transactions.id, id));
  });
}
