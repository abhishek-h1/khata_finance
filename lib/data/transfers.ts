import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { accounts, categories, transactions, transactionSplits, transfers } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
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

/**
 * For money out that was recorded as spending but went to one of your own accounts, such as a SIP.
 * The original entry is kept, so importing the same statement again still recognises it.
 */
export async function convertToTransfer(db: Db, id: string, toAccountId: string, categoryId: string | null = null): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(transactions).where(eq(transactions.id, id));
    if (!row) throw new TransactionError("This transaction no longer exists.");
    if (row.kind !== "expense" || row.amount >= 0 || row.transferId) throw new TransactionError("Only money you spent can be made a transfer.");
    const [other] = await tx
      .insert(transactions)
      .values({ accountId: toAccountId, date: row.date, amount: -row.amount, kind: "transfer", note: row.note })
      .returning({ id: transactions.id });
    return linkAsTransfer(tx, row.id, other.id, categoryId);
  });
}
