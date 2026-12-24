import { desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { cardStatements, transactions } from "@/lib/db/schema";
import { billStatus, cycleFor, type BillStatus, type CardCycle } from "@/lib/domain/cards";
import { addDays, type Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { listAccounts, type Account } from "./accounts";
import { TransactionError } from "./transactions";

export type Statement = typeof cardStatements.$inferSelect;
export type Bill = Statement & { paid: Paise; left: Paise; status: BillStatus };
export type CardBills = {
  account: Account;
  /** The cycle still running, with what has been charged in it so far. */
  open: { cycle: CardCycle; charged: Paise };
  /** The last closed cycle, when its bill has not been entered yet. */
  missing: { cycle: CardCycle; expected: Paise } | null;
  /** Newest first. */
  bills: Bill[];
};

export function cycleOf(account: Account, day: Day): CardCycle {
  if (account.kind !== "card" || !account.billingDay || !account.dueDay) throw new TransactionError("This is not a card with billing days.");
  return cycleFor(day, account.billingDay, account.dueDay);
}

const movements = (db: Db, accountId: string) =>
  db
    .select({ date: transactions.date, amount: transactions.amount, kind: transactions.kind })
    .from(transactions)
    .where(eq(transactions.accountId, accountId));

/** The current cycle and the charges in it up to `on`, less refunds. Payments are not charges. */
export async function openCycle(db: Db, account: Account, on: Day): Promise<{ cycle: CardCycle; charged: Paise }> {
  const cycle = cycleOf(account, on);
  const charges = (await movements(db, account.id)).filter(
    (row) => row.date >= cycle.start && row.date <= on && row.kind !== "adjustment" && !(row.kind === "transfer" && row.amount > 0),
  );
  return { cycle, charged: Math.max(0, -sum(charges.map((row) => row.amount))) };
}

/** What the card owes when the cycle closes, as a positive number. */
export async function expectedBill(db: Db, account: Account, cycle: CardCycle): Promise<Paise> {
  const found = (await listAccounts(db, cycle.end, { archived: true })).find((row) => row.id === account.id);
  return Math.max(0, -(found?.value ?? 0));
}

export async function saveStatement(
  db: Db,
  input: { accountId: string; periodEnd: Day; totalDue: Paise; minimumDue: Paise; dueDate: Day },
): Promise<void> {
  const account = (await listAccounts(db, input.periodEnd, { archived: true })).find((row) => row.id === input.accountId);
  if (!account) throw new TransactionError("This card no longer exists.");
  const cycle = cycleOf(account, input.periodEnd);
  if (input.dueDate <= input.periodEnd) throw new TransactionError("The due date must be after the bill date.");
  const { totalDue, minimumDue, dueDate } = input;
  await db
    .insert(cardStatements)
    .values({ ...input, periodStart: cycle.start })
    .onConflictDoUpdate({ target: [cardStatements.accountId, cardStatements.periodEnd], set: { totalDue, minimumDue, dueDate } });
}

/** Payments are money transferred to the card after the bill date, up to the day the next bill is made. */
async function billsFor(db: Db, account: Account, on: Day): Promise<Bill[]> {
  const [statements, rows] = await Promise.all([
    db.select().from(cardStatements).where(eq(cardStatements.accountId, account.id)).orderBy(desc(cardStatements.periodEnd)),
    movements(db, account.id),
  ]);
  return statements.map((statement) => {
    const nextEnd = cycleOf(account, addDays(statement.periodEnd, 1)).end;
    const paid = sum(
      rows
        .filter((row) => row.kind === "transfer" && row.amount > 0 && row.date > statement.periodEnd && row.date <= nextEnd)
        .map((row) => row.amount),
    );
    return {
      ...statement,
      paid,
      left: Math.max(0, statement.totalDue - paid),
      status: billStatus({ totalDue: statement.totalDue, paid, due: statement.dueDate }, on),
    };
  });
}

export async function cardBills(db: Db, account: Account, on: Day): Promise<CardBills> {
  const [open, bills] = await Promise.all([openCycle(db, account, on), billsFor(db, account, on)]);
  const closed = cycleOf(account, addDays(open.cycle.start, -1));
  const missing =
    closed.end >= account.openingDate && !bills.some((bill) => bill.periodEnd === closed.end)
      ? { cycle: closed, expected: await expectedBill(db, account, closed) }
      : null;
  return { account, open, missing, bills };
}

/** Every active card with its bills. */
export async function listBills(db: Db, on: Day): Promise<CardBills[]> {
  const cards = (await listAccounts(db, on)).filter((account) => account.kind === "card" && account.billingDay && account.dueDay);
  return Promise.all(cards.map((account) => cardBills(db, account, on)));
}
