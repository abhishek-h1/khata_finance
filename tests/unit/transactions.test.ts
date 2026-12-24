import { beforeEach, expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { createTransaction, getTransaction, listTransactions, recentMerchants, updateTransaction, type TransactionInput } from "@/lib/data/transactions";
import { spendingByCategory } from "@/lib/data/reports";
import type { Db } from "@/lib/db";
import { transactions } from "@/lib/db/schema";
import { readSplits, transactionForm } from "@/lib/domain/transaction-form";
import { testDb } from "../db";

let db: Db;
let accountId: string;
beforeEach(async () => {
  db = await testDb();
  accountId = await createAccount(db, { name: "Card", kind: "card", openingBalance: 0, openingDate: "2027-01-01" });
});

const form = { amount: "500", kind: "expense", accountId: "4f0c5a1e-8d8b-4f57-9a57-1a2b3c4d5e6f", categoryId: "", date: "2027-01-02" };
const expense = (over: Partial<TransactionInput> = {}): TransactionInput => ({
  accountId, date: "2027-01-02", amount: -12000, kind: "expense", splits: [{ categoryId: null, amount: -12000 }], ...over,
});

it.each([
  [{}, -50000],
  [{ refund: "on" }, 50000],
  [{ kind: "income" }, 50000],
])("signs the amount for %o", (over, amount) => expect(transactionForm.parse({ ...form, ...over }).amount).toBe(amount));

it("rejects zero and minus amounts", () => {
  for (const amount of ["0", "-5", ""]) expect(transactionForm.safeParse({ ...form, amount }).success).toBe(false);
});

it("lowers the account value by an expense", async () => {
  const id = await createTransaction(db, expense());
  expect((await getTransaction(db, id))?.splits).toMatchObject([{ amount: -12000 }]);
  expect((await listAccounts(db, "2027-01-31"))[0].value).toBe(-12000);
});

it("saves nothing when the splits do not add up or the category is the wrong kind", async () => {
  await expect(createTransaction(db, expense({ splits: [{ categoryId: null, amount: -100 }] }))).rejects.toThrow("add up");
  const salary = (await listCategories(db)).find((main) => main.kind === "income")!.children[0];
  await expect(createTransaction(db, expense({ splits: [{ categoryId: salary.id, amount: -12000 }] }))).rejects.toThrow("spending category");
  expect(await db.select().from(transactions)).toHaveLength(0);
});

it("lists each recent merchant once, newest first", async () => {
  for (const [merchant, date] of [["Cafe", "2027-01-02"], ["Grocer", "2027-01-03"], ["cafe", "2027-01-04"]]) {
    await createTransaction(db, expense({ merchant, date }));
  }
  expect((await recentMerchants(db, 5)).map((recent) => recent.merchant)).toEqual(["cafe", "Grocer"]);
});

it("reports spending: splits, refunds, period edges and exclusions", async () => {
  const mains = await listCategories(db);
  const household = mains.find((main) => main.name === "Household")!;
  const groceries = household.children[0].id;
  const care = mains.find((main) => main.name === "Shopping")!.children.find((child) => child.name === "Personal care")!.id;
  await createTransaction(db, expense({ date: "2027-01-01", amount: -200000, splits: [{ categoryId: groceries, amount: -150000 }, { categoryId: care, amount: -50000 }] }));
  await createTransaction(db, expense({ date: "2027-01-31", amount: 30000, splits: [{ categoryId: groceries, amount: 30000 }] }));
  await createTransaction(db, expense({ date: "2027-02-01" }));
  await createTransaction(db, expense({ kind: "income", amount: 999, splits: [{ categoryId: null, amount: 999 }] }));
  await createTransaction(db, expense({ kind: "transfer", splits: [] }));

  const report = await spendingByCategory(db, { from: "2027-01-01", to: "2027-01-31" });
  expect(report).toMatchObject({ total: -170000, needsCategory: 0 });
  expect(report.categories.map((main) => [main.name, main.total])).toEqual([["Household", -120000], ["Shopping", -50000]]);
  expect(await listTransactions(db, { from: "2027-01-01", to: "2027-01-31", categoryId: household.id })).toHaveLength(2);
});

it("keeps the old splits when an update fails", async () => {
  const id = await createTransaction(db, expense());
  await expect(updateTransaction(db, id, expense({ amount: -500 }))).rejects.toThrow("add up");
  expect(await getTransaction(db, id)).toMatchObject({ amount: -12000, splits: [{ amount: -12000 }] });
});

it("reads split rows as parts of the signed total", () => {
  const rows = { split: "on", splitAmount0: "1500", splitAmount1: "500" };
  expect(readSplits(rows, -200000, null)).toMatchObject({ ok: true, splits: [{ amount: -150000 }, { amount: -50000 }] });
  expect(readSplits(rows, -300000, null)).toMatchObject({ ok: false });
});
