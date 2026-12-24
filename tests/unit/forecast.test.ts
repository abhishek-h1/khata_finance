import { beforeEach, expect, it } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { setBudget } from "@/lib/data/budgets";
import { listCategories } from "@/lib/data/categories";
import { forecastInput } from "@/lib/data/forecast";
import { createRecurring, recordRecurring, type RecurringInput } from "@/lib/data/recurring";
import { createTransaction } from "@/lib/data/transactions";
import type { Db } from "@/lib/db";
import { forecast } from "@/lib/domain/forecast";
import { testDb } from "../db";

let db: Db;
let bank: string;
let rent: string;
let food: string;
beforeEach(async () => {
  db = await testDb();
  bank = await account("Bank", "bank", 1000000);
  const mains = await listCategories(db);
  rent = mains[0].children[0].id;
  food = mains[2].children[0].id;
});

const account = (name: string, kind: "bank" | "card" | "investment", openingBalance = 0) =>
  createAccount(db, { name, kind, openingBalance, openingDate: "2026-01-01", ...(kind === "card" ? { billingDay: 15, dueDay: 5 } : {}) });
const spend = (date: string, amount: number, categoryId: string, accountId = bank, oneTime = false) =>
  createTransaction(db, { accountId, date, amount, kind: "expense", oneTime, splits: [{ categoryId, amount }] });
const repeat = (over: Partial<RecurringInput>) =>
  createRecurring(db, { name: "Item", kind: "expense", amount: -100000, accountId: bank, frequency: "monthly", startDate: "2027-01-05", ...over });
/** Three full months before April 2027. */
const history = async (amount: number, categoryId: string, accountId = bank) => {
  for (const date of ["2027-01-01", "2027-02-10", "2027-03-10"]) await spend(date, amount, categoryId, accountId);
};
const input = async () => (await forecastInput(db, "2027-04-30")).input;

it("counts rent once when it is both repeating and recorded, and ignores a one-time laptop", async () => {
  const id = await repeat({ categoryId: rent, amount: -200000 });
  for (const date of ["2027-01-05", "2027-02-05", "2027-03-05"]) await recordRecurring(db, id, date, { amount: 200000, date });
  await history(-30000, food);
  await spend("2027-03-12", -900000, food, bank, true);
  const result = await input();
  expect(result.usualFromBank).toBe(-30000);
  expect(result.recurring.map((item) => item.amount)).toEqual([-200000]);
});

it("takes a SIP off the balance and leaves out moves between banks", async () => {
  const fund = await account("Fund", "investment");
  const savings = await account("Savings", "bank");
  await repeat({ kind: "transfer", toAccountId: fund, amount: -50000 });
  await repeat({ kind: "transfer", toAccountId: savings, amount: -70000 });
  expect((await input()).recurring.map((item) => item.amount)).toEqual([-50000]);
});

it("takes card spending from the bank a month later", async () => {
  const card = await account("Card", "card");
  await history(-30000, food, card);
  const result = await input();
  expect([result.usualFromBank, result.usualOnCards, result.cardDuesFirstMonth]).toEqual([0, -30000, -90000]);
  expect(forecast(result).months.slice(0, 2).map((month) => month.change)).toEqual([-90000, -30000]);
});

it("uses budgets, at one level each, while there is under three months of history", async () => {
  await spend("2027-03-10", -500, food);
  const main = (await listCategories(db))[2].id;
  await setBudget(db, main, "2027-04", 40000);
  await setBudget(db, food, "2027-04", 10000);
  const result = await forecastInput(db, "2027-04-30");
  expect(result.input.usualFromBank).toBe(-40000);
  expect(result.details.usualFromBudgets).toBe(true);
});
