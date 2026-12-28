import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { accounts, categories, recurringItems, transactions } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import type { Paise } from "@/lib/domain/money";
import { dueDates, recordWindow } from "@/lib/domain/recurring";
import { movementRows } from "./accounts";
import { createTransaction, TransactionError } from "./transactions";
import { createTransfer } from "./transfers";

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

/** Creates the transaction or transfer for one due date. `amount` is positive. */
export async function recordRecurring(db: Db, itemId: string, dueDate: Day, { amount, date }: { amount: Paise; date: Day }): Promise<void> {
  if (amount <= 0) throw new TransactionError("Enter an amount above zero.");
  await db.transaction(async (tx) => {
    const item = await getRecurring(tx, itemId);
    if (!item?.active || !dueDates(item, dueDate, dueDate).length) throw new TransactionError("This payment is no longer due.");
    const window = recordWindow(dueDate);
    if (date < window.from || date > window.to) {
      throw new TransactionError("Pick a date within 10 days of the due date, or add it as a normal transaction.");
    }
    if ((await recordedDates(tx, [itemId], window.from, window.to)).length) throw new TransactionError("This one is already recorded.");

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
