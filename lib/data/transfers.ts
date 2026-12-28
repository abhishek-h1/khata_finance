import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { accounts, categories, transactions, transactionSplits, transfers } from "@/lib/db/schema";
import { addDays, daysBetween, type Day } from "@/lib/domain/dates";
import type { Paise } from "@/lib/domain/money";
import { transferKind } from "@/lib/domain/transfer-form";
import { TransactionError } from "./transactions";

export type TransferInput = {
  fromAccountId: string;
  toAccountId: string;
  /** Positive. */
  amount: Paise;
  date: Day;
  note: string;
  categoryId?: string | null;
};
export type Transfer = TransferInput & { id: string; kind: "card_payment" | "investment" | "account"; categoryId: string | null };

/** Checks the two accounts and gives back what the transfers row should say. */
async function describeTransfer(db: Db, fromAccountId: string, toAccountId: string, categoryId: string | null) {
  if (fromAccountId === toAccountId) throw new TransactionError("Pick two different accounts.");
  const found = await db.select().from(accounts).where(inArray(accounts.id, [fromAccountId, toAccountId]));
  const to = found.find((account) => account.id === toAccountId);
  if (found.length !== 2 || !to) throw new TransactionError("Pick two accounts that exist.");
  const kind = transferKind(to.kind);
  if (kind !== "investment" || !categoryId) return { kind, categoryId: null };
  const [category] = await db.select().from(categories).where(eq(categories.id, categoryId));
  if (!category?.parentId || category.kind !== "investment") throw new TransactionError("Pick an investment category.");
  return { kind, categoryId };
}

export async function createTransfer(db: Db, input: TransferInput): Promise<string> {
  if (input.amount <= 0) throw new TransactionError("Enter an amount above zero.");
  return db.transaction(async (tx) => {
    const values = await describeTransfer(tx, input.fromAccountId, input.toAccountId, input.categoryId ?? null);
    const [transfer] = await tx.insert(transfers).values(values).returning({ id: transfers.id });
    const side = { date: input.date, note: input.note, kind: "transfer" as const, transferId: transfer.id };
    await tx.insert(transactions).values([
      { ...side, accountId: input.fromAccountId, amount: -input.amount },
      { ...side, accountId: input.toAccountId, amount: input.amount },
    ]);
    return transfer.id;
  });
}

async function sides(db: Db, id: string) {
  const [transfer] = await db.select().from(transfers).where(eq(transfers.id, id));
  const rows = await db.select().from(transactions).where(eq(transactions.transferId, id));
  const from = rows.find((row) => row.amount < 0);
  const to = rows.find((row) => row.amount > 0);
  return transfer && from && to ? { transfer, from, to } : null;
}

export async function getTransfer(db: Db, id: string): Promise<Transfer | null> {
  const found = await sides(db, id);
  if (!found) return null;
  const { transfer, from, to } = found;
  return { id, kind: transfer.kind, categoryId: transfer.categoryId, fromAccountId: from.accountId, toAccountId: to.accountId, amount: to.amount, date: from.date, note: from.note };
}

export async function updateTransfer(db: Db, id: string, input: TransferInput): Promise<void> {
  if (input.amount <= 0) throw new TransactionError("Enter an amount above zero.");
  await db.transaction(async (tx) => {
    const found = await sides(tx, id);
    if (!found) throw new TransactionError("This transfer no longer exists.");
    const values = await describeTransfer(tx, input.fromAccountId, input.toAccountId, input.categoryId ?? null);
    await tx.update(transfers).set(values).where(eq(transfers.id, id));
    // Imported sides can be a day or two apart. Keep that unless the date was changed.
    const toDate = input.date === found.from.date ? found.to.date : input.date;
    await tx.update(transactions).set({ accountId: input.fromAccountId, amount: -input.amount, date: input.date, note: input.note }).where(eq(transactions.id, found.from.id));
    await tx.update(transactions).set({ accountId: input.toAccountId, amount: input.amount, date: toDate, note: input.note }).where(eq(transactions.id, found.to.id));
  });
}

export async function deleteTransfer(db: Db, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(transactions).where(eq(transactions.transferId, id));
    await tx.delete(transfers).where(eq(transfers.id, id));
  });
}

/** Turns two transactions that are already recorded, one out and one in, into a transfer. */
export async function linkAsTransfer(db: Db, firstId: string, secondId: string, categoryId: string | null = null): Promise<string> {
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(transactions).where(inArray(transactions.id, [firstId, secondId]));
    if (rows.length !== 2) throw new TransactionError("Pick two different transactions.");
    const [from, to] = [...rows].sort((a, b) => a.amount - b.amount);
    if (from.transferId || to.transferId) throw new TransactionError("One of these is already part of a transfer.");
    if (from.amount >= 0 || from.amount !== -to.amount) throw new TransactionError("The amounts must be equal, one out and one in.");
    const values = await describeTransfer(tx, from.accountId, to.accountId, categoryId);
    const [transfer] = await tx.insert(transfers).values(values).returning({ id: transfers.id });
    await tx.delete(transactionSplits).where(inArray(transactionSplits.transactionId, [from.id, to.id]));
    await tx.update(transactions).set({ kind: "transfer", transferId: transfer.id, oneTime: false }).where(inArray(transactions.id, [from.id, to.id]));
    return transfer.id;
  });
}

/** An entry in another account that is probably the other side of this one: opposite amount, within three days. */
export async function otherSide(db: Db, row: { date: Day; amount: Paise }, accountId: string): Promise<string | null> {
  const found = await db
    .select({ id: transactions.id, date: transactions.date })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, accountId), eq(transactions.amount, -row.amount), isNull(transactions.transferId),
        inArray(transactions.kind, ["expense", "income"]), gte(transactions.date, addDays(row.date, -3)), lte(transactions.date, addDays(row.date, 3)),
      ),
    );
  const gap = (date: Day) => Math.abs(daysBetween(date, row.date));
  return found.sort((a, b) => gap(a.date) - gap(b.date))[0]?.id ?? null;
}

/**
 * For an entry recorded as spending, income or a refund that was really a move to or from one of your
 * own accounts, such as a SIP or a card bill payment. Uses the other account's entry when it has one.
 * The original entry is kept, so importing the same statement again still recognises it.
 */
export async function convertToTransfer(db: Db, id: string, otherAccountId: string, categoryId: string | null = null): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(transactions).where(eq(transactions.id, id));
    if (!row) throw new TransactionError("This transaction no longer exists.");
    if ((row.kind !== "expense" && row.kind !== "income") || row.transferId) throw new TransactionError("Only money you spent or received can be made a transfer.");
    const existing = await otherSide(tx, row, otherAccountId);
    if (existing) return linkAsTransfer(tx, row.id, existing, categoryId);
    const [other] = await tx
      .insert(transactions)
      .values({ accountId: otherAccountId, date: row.date, amount: -row.amount, kind: "transfer", note: row.note })
      .returning({ id: transactions.id });
    return linkAsTransfer(tx, row.id, other.id, categoryId);
  });
}
