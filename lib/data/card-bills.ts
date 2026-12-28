import { desc, eq } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { cardStatements } from "@/lib/db/schema";
import { BILL_DATE_SLACK, billStatus, cycleFor, cycleNear, type BillStatus, type CardCycle } from "@/lib/domain/cards";
import { addDays, daysBetween, formatDay, type Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { listAccounts, movementRows, type Account } from "./accounts";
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

const movements = async (db: Db, accountId: string) => (await movementRows(db)).filter((row) => row.accountId === accountId);

const statementRows = cache(async (db: Db) => db.select().from(cardStatements).orderBy(desc(cardStatements.periodEnd)));
const statementsOf = async (db: Db, accountId: string) => (await statementRows(db)).filter((row) => row.accountId === accountId);

/** The billing day's closing date for the cycle a saved bill belongs to. Banks move the real date a few days. */
const usualEnd = (account: Account, billDate: Day) => cycleNear(billDate, account.billingDay!, account.dueDay!).end;

/** The cycle running on `on`, starting the day after the last real bill date when one was entered. */
async function runningCycle(db: Db, account: Account, on: Day): Promise<CardCycle> {
  let cycle = cycleOf(account, on);
  const last = (await statementsOf(db, account.id)).find((row) => row.periodEnd <= on);
  if (!last) return cycle;
  const billed = usualEnd(account, last.periodEnd);
  // The bill came before the billing day, so new charges already belong to the next one.
  if (billed >= cycle.end) cycle = cycleOf(account, addDays(cycle.end, 1));
  return billed === addDays(cycle.start, -1) ? { ...cycle, start: addDays(last.periodEnd, 1) } : cycle;
}

/** The current cycle and the charges in it up to `on`, less refunds. Payments are not charges. */
export async function openCycle(db: Db, account: Account, on: Day): Promise<{ cycle: CardCycle; charged: Paise }> {
  const cycle = await runningCycle(db, account, on);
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

/** What the bill would be for each date it could carry around `around`. */
export async function expectedAround(db: Db, account: Account, around: Day): Promise<Record<Day, Paise>> {
  const first = addDays(around, -BILL_DATE_SLACK);
  const rows = await movements(db, account.id);
  const owedFirst = -sum([account.openingBalance, ...rows.filter((row) => row.date >= account.openingDate && row.date <= first).map((row) => row.amount)]);
  return Object.fromEntries(
    Array.from({ length: BILL_DATE_SLACK * 2 + 1 }, (_, index) => {
      const day = addDays(first, index);
      const since = sum(rows.filter((row) => row.date > first && row.date <= day).map((row) => row.amount));
      return [day, Math.max(0, owedFirst - since)];
    }),
  );
}

/** `periodEnd` is the date printed on the bill. Saving again for the same cycle replaces the bill. */
export async function saveStatement(
  db: Db,
  input: { accountId: string; periodEnd: Day; totalDue: Paise; minimumDue: Paise; dueDate: Day },
): Promise<void> {
  const account = (await listAccounts(db, input.periodEnd, { archived: true })).find((row) => row.id === input.accountId);
  if (!account) throw new TransactionError("This card no longer exists.");
  cycleOf(account, input.periodEnd);
  const cycle = cycleNear(input.periodEnd, account.billingDay!, account.dueDay!);
  if (input.dueDate <= input.periodEnd) throw new TransactionError("The due date must be after the bill date.");
  const { totalDue, minimumDue, dueDate, periodEnd } = input;
  await db.transaction(async (tx) => {
    const rows = await tx.select().from(cardStatements).where(eq(cardStatements.accountId, account.id));
    const forCycle = (end: Day) => rows.find((row) => usualEnd(account, row.periodEnd) === end);
    const same = forCycle(cycle.end);
    if (same?.periodEnd !== periodEnd && Math.abs(daysBetween(cycle.end, periodEnd)) > BILL_DATE_SLACK) {
      throw new TransactionError(`Enter a bill date within ${BILL_DATE_SLACK} days of ${formatDay(cycle.end)}, or change the card's billing day.`);
    }
    const previous = forCycle(addDays(cycle.start, -1));
    const next = forCycle(cycleOf(account, addDays(cycle.end, 1)).end);
    const values = { periodStart: previous ? addDays(previous.periodEnd, 1) : cycle.start, periodEnd, totalDue, minimumDue, dueDate };
    if (same) await tx.update(cardStatements).set(values).where(eq(cardStatements.id, same.id));
    else await tx.insert(cardStatements).values({ ...values, accountId: account.id });
    if (next) await tx.update(cardStatements).set({ periodStart: addDays(periodEnd, 1) }).where(eq(cardStatements.id, next.id));
  });
}

/** Payments are money transferred to the card after the bill date, up to the day the next bill is made. */
async function billsFor(db: Db, account: Account, on: Day): Promise<Bill[]> {
  const [statements, rows] = await Promise.all([statementsOf(db, account.id), movements(db, account.id)]);
  return statements.map((statement) => {
    const following = cycleOf(account, addDays(usualEnd(account, statement.periodEnd), 1)).end;
    const nextEnd = statements.find((row) => usualEnd(account, row.periodEnd) === following)?.periodEnd ?? following;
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
  const closed = cycleOf(account, addDays(cycleOf(account, open.cycle.end).start, -1));
  const entered = (end: Day) => bills.find((bill) => usualEnd(account, bill.periodEnd) === end);
  const previous = entered(addDays(closed.start, -1));
  const missing =
    closed.end >= account.openingDate && !entered(closed.end)
      ? {
          cycle: previous ? { ...closed, start: addDays(previous.periodEnd, 1) } : closed,
          expected: await expectedBill(db, account, closed),
        }
      : null;
  return { account, open, missing, bills };
}

/** Every active card with its bills. */
export async function listBills(db: Db, on: Day): Promise<CardBills[]> {
  const cards = (await listAccounts(db, on)).filter((account) => account.kind === "card" && account.billingDay && account.dueDay);
  return Promise.all(cards.map((account) => cardBills(db, account, on)));
}
