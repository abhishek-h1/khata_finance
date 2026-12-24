import { beforeEach, expect, it } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { homeSummary } from "@/lib/data/home";
import { createRecurring, recordRecurring, type RecurringInput } from "@/lib/data/recurring";
import { getSettings, saveSettings } from "@/lib/data/settings";
import { createTransaction } from "@/lib/data/transactions";
import type { Db } from "@/lib/db";
import { settingsForm } from "@/lib/domain/settings-form";
import { testDb } from "../db";

let db: Db;
let bank: string;
let card: string;
beforeEach(async () => {
  db = await testDb();
  bank = await account("Bank", "bank", 100000);
  card = await account("Card", "card");
  await saveSettings(db, { monthStartDay: 28, safetyAmount: 0 });
});

const account = (name: string, kind: "bank" | "card" | "investment", openingBalance = 0) =>
  createAccount(db, { name, kind, openingBalance, openingDate: "2027-01-01", ...(kind === "card" ? { billingDay: 15, dueDay: 5 } : {}) });
const repeat = (over: Partial<RecurringInput>) =>
  createRecurring(db, { name: "Rent", kind: "expense", amount: -40000, accountId: bank, frequency: "monthly", startDate: "2027-01-05", ...over });
const swipe = (amount: number) => createTransaction(db, { accountId: card, date: "2027-02-01", amount, kind: "expense", splits: [{ categoryId: null, amount }] });

it("takes card dues and rent from the bank, without counting a card subscription twice", async () => {
  await swipe(-10000);
  await repeat({});
  await repeat({ name: "Streaming", amount: -5000, accountId: card, startDate: "2027-01-10" });
  await repeat({ name: "Card bill", kind: "transfer", toAccountId: card, startDate: "2027-01-05" });
  await repeat({ name: "Move", kind: "transfer", toAccountId: await account("Savings", "bank"), startDate: "2027-01-05" });
  const home = await homeSummary(db, "2027-02-01");
  expect(home).toMatchObject({ bankAndCash: 100000, cardDues: 10000, plannedBeforeSalary: 40000, safe: 50000, salaryDay: "2027-02-28" });
  expect(home.bills.map((bill) => bill.name)).toContain("Streaming");
  expect(home.needsCategory).toEqual({ count: 1, latest: "2027-02-01" });
});

it("leaves out a recorded bill and counts a SIP", async () => {
  const id = await repeat({});
  await repeat({ name: "SIP", kind: "transfer", toAccountId: await account("Fund", "investment"), amount: -7000, startDate: "2027-01-10" });
  await recordRecurring(db, id, "2027-02-05", { amount: 40000, date: "2027-02-01" });
  expect(await homeSummary(db, "2027-02-01")).toMatchObject({ bankAndCash: 60000, plannedBeforeSalary: 7000, safe: 53000 });
});

it("looks to next month's salary on salary day", async () => {
  await repeat({ startDate: "2027-01-28" });
  expect((await homeSummary(db, "2027-02-27")).salaryDay).toBe("2027-02-28");
  expect(await homeSummary(db, "2027-02-28")).toMatchObject({ salaryDay: "2027-03-28", plannedBeforeSalary: 40000 });
});

it("goes below zero when more is owed than held", async () => {
  const food = (await listCategories(db))[2].children[0].id;
  await createTransaction(db, { accountId: card, date: "2027-02-01", amount: -150000, kind: "expense", splits: [{ categoryId: food, amount: -150000 }] });
  const home = await homeSummary(db, "2027-02-01");
  expect(home.safe).toBe(-50000);
  expect(home.hasRecurring).toBe(false);
});

it("saves settings and refuses bad ones", async () => {
  expect(await getSettings(db)).toMatchObject({ monthStartDay: 28 });
  expect(settingsForm.parse({ monthStartDay: "1", safetyAmount: "20,000" })).toEqual({ monthStartDay: 1, safetyAmount: 2000000 });
  for (const bad of [{ monthStartDay: "32", safetyAmount: "" }, { monthStartDay: "", safetyAmount: "" }, { monthStartDay: "1", safetyAmount: "-5" }]) {
    expect(settingsForm.safeParse(bad).success).toBe(false);
  }
});
