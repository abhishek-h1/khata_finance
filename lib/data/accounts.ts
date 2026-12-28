import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { accounts, transactions, valuations } from "@/lib/db/schema";
import type { Day } from "@/lib/domain/dates";
import { accountValue } from "@/lib/domain/net-worth";
import type { Paise } from "@/lib/domain/money";

export type Account = typeof accounts.$inferSelect;
export type AccountWithValue = Account & { value: Paise };

// `cache` shares one read between everything drawn for a page. Server actions always read afresh.
const accountRows = cache(async (db: Db) => db.select().from(accounts).orderBy(asc(accounts.createdAt), asc(accounts.name)));
const valuationRows = cache(async (db: Db) => db.select().from(valuations));

/** The bare facts of every transaction, read once per page. Do not change the rows. */
export const movementRows = cache(async (db: Db) =>
  db
    .select({
      accountId: transactions.accountId,
      date: transactions.date,
      amount: transactions.amount,
      kind: transactions.kind,
      recurringItemId: transactions.recurringItemId,
    })
    .from(transactions),
);

/** Every account with its worth at the end of `on`. Archived accounts are left out by default. */
export async function listAccounts(db: Db, on: Day, options: { archived?: boolean } = {}): Promise<AccountWithValue[]> {
  const [rows, movements, values] = await Promise.all([
    accountRows(db),
    movementRows(db),
    valuationRows(db),
  ]);
  return rows
    .filter((account) => options.archived || !account.archived)
    .map((account) => ({
      ...account,
      value: accountValue(
        {
          openingBalance: account.openingBalance,
          openingDate: account.openingDate,
          movements: movements.filter((movement) => movement.accountId === account.id),
          valuations: values.filter((value) => value.accountId === account.id),
        },
        on,
      ),
    }));
}

export async function getAccount(db: Db, id: string): Promise<Account | null> {
  const [account] = await db.select().from(accounts).where(eq(accounts.id, id));
  return account ?? null;
}

export type AccountInput = Omit<typeof accounts.$inferInsert, "id" | "createdAt" | "archived">;

export async function createAccount(db: Db, input: AccountInput): Promise<string> {
  const [created] = await db.insert(accounts).values(input).returning({ id: accounts.id });
  return created.id;
}

export async function updateAccount(db: Db, id: string, input: AccountInput): Promise<void> {
  await db.update(accounts).set(input).where(eq(accounts.id, id));
}

/** Accounts are archived, never deleted, so past months stay correct. */
export async function setAccountArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.update(accounts).set({ archived }).where(eq(accounts.id, id));
}
