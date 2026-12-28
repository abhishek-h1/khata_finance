import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { COPIED, copyData } from "@/lib/data/copy";
import { createTransaction, listTransactions } from "@/lib/data/transactions";
import { createTransfer } from "@/lib/data/transfers";
import * as auth from "@/lib/db/auth-schema";
import * as schema from "@/lib/db/schema";
import { testDb } from "../db";

it("copies everything into a new database, once", async () => {
  const [from, to] = [await testDb(), await testDb()];
  const bank = await createAccount(from, { name: "Bank", kind: "bank", openingBalance: 100000, openingDate: "2027-01-01" });
  const cash = await createAccount(from, { name: "Cash", kind: "cash", openingBalance: 0, openingDate: "2027-01-01" });
  await createTransaction(from, { accountId: bank, date: "2027-01-02", amount: -5000, kind: "expense", splits: [{ categoryId: null, amount: -5000 }] });
  await createTransfer(from, { fromAccountId: bank, toAccountId: cash, amount: 2000, date: "2027-01-03", note: "" });

  const copied = await copyData(from, to);
  expect([copied.accounts, copied.transactions, copied.transfers]).toEqual([2, 3, 1]);
  expect(await listAccounts(to, "2027-01-31")).toEqual(await listAccounts(from, "2027-01-31"));
  expect(await listTransactions(to, { from: "2027-01-01", to: "2027-01-31" })).toEqual(await listTransactions(from, { from: "2027-01-01", to: "2027-01-31" }));
  await expect(copyData(from, to)).rejects.toThrow("already has data");
});

it("does not forget a table", () => {
  const names = (tables: unknown[]) => tables.filter((table) => is(table, PgTable)).map((table) => getTableName(table as PgTable));
  const signIn = names(Object.values(auth));
  expect(names(COPIED).sort()).toEqual(names(Object.values(schema)).filter((name) => !signIn.includes(name)).sort());
});
