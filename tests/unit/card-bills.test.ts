import { beforeEach, expect, it } from "vitest";
import { createAccount, getAccount, type Account } from "@/lib/data/accounts";
import { expectedBill, listBills, openCycle, saveStatement } from "@/lib/data/card-bills";
import { createTransaction } from "@/lib/data/transactions";
import { createTransfer } from "@/lib/data/transfers";
import type { Db } from "@/lib/db";
import { testDb } from "../db";

let db: Db;
let bank: string;
let card: Account;
beforeEach(async () => {
  db = await testDb();
  bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 1000000, openingDate: "2027-01-01" });
  const id = await createAccount(db, { name: "Card", kind: "card", openingBalance: 0, openingDate: "2027-01-01", billingDay: 15, dueDay: 5 });
  card = (await getAccount(db, id))!;
});

const charge = (date: string, amount: number) =>
  createTransaction(db, { accountId: card.id, date, amount, kind: "expense", splits: [{ categoryId: null, amount }] });
const pay = (date: string, amount: number) => createTransfer(db, { fromAccountId: bank, toAccountId: card.id, amount, date, note: "" });
const bill = (totalDue: number) => saveStatement(db, { accountId: card.id, periodEnd: "2027-01-15", totalDue, minimumDue: 0, dueDate: "2027-02-05" });
const latest = async (on: string) => (await listBills(db, on))[0].bills[0];

it("puts the billing day in the closing bill, and lets a refund lower it", async () => {
  await charge("2027-01-15", -100000);
  await charge("2027-01-15", 20000);
  await charge("2027-01-16", -5000);
  const { cycle, charged } = await openCycle(db, card, "2027-01-20");
  expect([cycle.start, charged]).toEqual(["2027-01-16", 5000]);
  const missing = (await listBills(db, "2027-01-20"))[0].missing!;
  expect([missing.cycle.end, missing.expected]).toEqual(["2027-01-15", 80000]);
  expect(await expectedBill(db, card, missing.cycle)).toBe(80000);
  await bill(80000);
  expect(await latest("2027-01-20")).toMatchObject({ paid: 0, left: 80000, status: "due" });
});

it("moves from part paid to paid, never leaving a negative amount", async () => {
  await bill(80000);
  await pay("2027-01-20", 30000);
  expect(await latest("2027-01-25")).toMatchObject({ paid: 30000, left: 50000, status: "part-paid" });
  expect(await latest("2027-02-06")).toMatchObject({ status: "overdue" });
  await pay("2027-02-04", 90000);
  expect(await latest("2027-02-06")).toMatchObject({ paid: 120000, left: 0, status: "paid" });
});

it("updates a bill saved twice for the same period", async () => {
  await bill(80000);
  await bill(90000);
  const all = (await listBills(db, "2027-01-20"))[0];
  expect(all.bills.map((row) => row.totalDue)).toEqual([90000]);
  expect(all.missing).toBeNull();
});
