import { beforeEach, expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { saveImport, undoImport } from "@/lib/data/imports";
import { spendingByCategory } from "@/lib/data/reports";
import { createTransaction, getTransaction, updateTransaction } from "@/lib/data/transactions";
import type { Db } from "@/lib/db";
import { importChanges, transactions, transactionSplits, transfers } from "@/lib/db/schema";
import type { StatementRow } from "@/lib/domain/statement";
import { testDb } from "../db";

let db: Db;
let bank: string;
let card: string;
let groceries: string;
beforeEach(async () => {
  db = await testDb();
  bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 1000000, openingDate: "2027-01-01" });
  card = await createAccount(db, { name: "Card", kind: "card", openingBalance: 0, openingDate: "2027-01-01", billingDay: 15, dueDay: 5 });
  groceries = (await listCategories(db)).find((main) => main.name === "Household")!.children[0].id;
});

const row = (date: string, amount: number, description = "SHOP"): StatementRow => ({ date, amount, description, reference: null, balance: null });
const run = (rows: StatementRow[], accountId = bank, decisions = rows.map(() => ({ action: "auto" as const, categoryId: null as string | null, transferWith: null as string | null }))) =>
  saveImport(db, { accountId, fileName: "a.csv", rows, opening: null, closing: null, decisions });
const manual = () =>
  createTransaction(db, { accountId: bank, date: "2027-01-02", amount: -12000, kind: "expense", merchant: "My shop", note: "n", splits: [{ categoryId: groceries, amount: -12000 }] });
const everything = async () => ({
  transactions: (await db.select().from(transactions)).sort((a, b) => a.id.localeCompare(b.id)),
  splits: (await db.select().from(transactionSplits)).sort((a, b) => a.id.localeCompare(b.id)),
  transfers: await db.select().from(transfers),
});
const batchId = async () => (await db.select().from(importChanges))[0].batchId;

it("updates a manual entry, keeps its category, and adds nothing the second time", async () => {
  const id = await manual();
  const rows = [row("2027-01-03", -12000, "UPI SHOP"), row("2027-01-04", -500), row("2027-01-04", -500)];
  expect(await run(rows)).toEqual({ added: 2, matched: 1, duplicate: 0, skipped: 0 });
  expect(await getTransaction(db, id)).toMatchObject({ date: "2027-01-03", merchant: "My shop", splits: [{ categoryId: groceries }] });
  expect(await run(rows)).toEqual({ added: 0, matched: 0, duplicate: 3, skipped: 0 });
  expect(await db.select().from(transactions)).toHaveLength(3);
});

it("links a card payment seen from both sides, and undo restores every table", async () => {
  await manual();
  await run([row("2027-01-05", -500000, "CARD PAYMENT")]);
  const before = await everything();
  const [payment] = (await everything()).transactions.filter((t) => t.amount === -500000);
  const rows = [row("2027-01-06", 500000, "PAYMENT RECEIVED")];
  await run(rows, card, [{ action: "auto", categoryId: null, transferWith: payment.id }]);
  expect((await everything()).transfers).toHaveLength(1);
  expect((await spendingByCategory(db, { from: "2027-01-01", to: "2027-01-31" })).total).toBe(-12000);
  expect((await listAccounts(db, "2027-01-31")).map((a) => a.value)).toEqual([488000, 500000]);

  const batches = (await db.select().from(importChanges)).map((change) => change.batchId);
  expect(await undoImport(db, batches.at(-1)!)).toBe("undone");
  expect(await everything()).toEqual(before);
  await expect(undoImport(db, batches.at(-1)!)).rejects.toThrow("already");
});

it("warns before undoing an edited row", async () => {
  await run([row("2027-01-04", -500)]);
  const [added] = await db.select().from(transactions);
  await updateTransaction(db, added.id, { accountId: bank, date: added.date, amount: -500, kind: "expense", merchant: "New name", splits: [{ categoryId: groceries, amount: -500 }] });
  const id = await batchId();
  expect(await undoImport(db, id)).toBe("edited");
  expect(await db.select().from(transactions)).toHaveLength(1);
  expect(await undoImport(db, id, true)).toBe("undone");
  expect(await db.select().from(transactions)).toHaveLength(0);
});

it("saves nothing when a later row fails", async () => {
  const wrong = (await listCategories(db)).find((main) => main.kind === "income")!.children[0].id;
  const rows = [row("2027-01-04", -500), row("2027-01-05", -900)];
  await expect(run(rows, bank, [
    { action: "auto", categoryId: null, transferWith: null },
    { action: "auto", categoryId: wrong, transferWith: null },
  ])).rejects.toThrow("category");
  expect(await db.select().from(transactions)).toHaveLength(0);
});
