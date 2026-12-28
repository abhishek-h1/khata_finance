import { expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listBills, saveStatement } from "@/lib/data/card-bills";
import { listCategories } from "@/lib/data/categories";
import { homeSummary } from "@/lib/data/home";
import { netWorthOn } from "@/lib/data/net-worth";
import { createRecurring, recordRecurring, type RecurringInput } from "@/lib/data/recurring";
import { spendingByCategory } from "@/lib/data/reports";
import { createTransaction } from "@/lib/data/transactions";
import { createTransfer } from "@/lib/data/transfers";
import { testDb } from "../db";

// Every expected figure was worked out by hand before running the app. In paise.
it("gets one whole month right to the paisa", async () => {
  const db = await testDb();
  const openingDate = "2027-02-01";
  const bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 100000_00, openingDate });
  const card = await createAccount(db, { name: "Card", kind: "card", openingBalance: 0, openingDate, billingDay: 15, dueDay: 5 });
  const fund = await createAccount(db, { name: "Fund", kind: "investment", openingBalance: 50000_00, openingDate });
  const all = (await listCategories(db)).flatMap((main) => main.children);
  const id = (name: string) => all.find((child) => child.name === name)!.id;

  const monthly = async (name: string, amount: number, startDate: string, over: Partial<RecurringInput> = {}) =>
    createRecurring(db, { name, kind: "expense", amount, accountId: bank, startDate, ...over });
  const record = async (item: string, amount: number, date: string) => recordRecurring(db, item, date, { amount, date });
  await record(await monthly("Salary", 90000_00, "2027-02-01", { kind: "income", categoryId: id("Salary") }), 90000_00, "2027-02-01");
  await record(await monthly("Rent", -25000_00, "2027-02-02", { categoryId: id("Rent") }), 25000_00, "2027-02-02");
  await record(await monthly("SIP", -10000_00, "2027-02-05", { kind: "transfer", toAccountId: fund }), 10000_00, "2027-02-05");
  await monthly("Internet", -999_00, "2027-02-25", { categoryId: id("Internet") });

  const swipe = (date: string, parts: [string, number][], oneTime = false) =>
    createTransaction(db, {
      accountId: card, date, kind: "expense", oneTime, amount: parts.reduce((total, [, amount]) => total + amount, 0),
      splits: parts.map(([name, amount]) => ({ categoryId: id(name), amount })),
    });
  await swipe("2027-02-10", [["Groceries", -2499_50]]);
  await swipe("2027-02-12", [["Groceries", 499_50]]);
  await swipe("2027-02-14", [["Eating out", -1000_25], ["Movies and events", -500_50]]);
  await swipe("2027-02-15", [["Electronics", -60000_00]], true); // On the billing day, so on this bill.
  await swipe("2027-02-16", [["Fuel", -750_00]]);
  await saveStatement(db, { accountId: card, periodEnd: "2027-02-15", totalDue: 63500_75, minimumDue: 0, dueDate: "2027-03-05" });
  await createTransfer(db, { fromAccountId: bank, toAccountId: card, amount: 20000_00, date: "2027-02-18", note: "" });

  const on = "2027-02-20";
  expect(Object.fromEntries((await listAccounts(db, on)).map((account) => [account.name, account.value]))).toEqual({
    Bank: 135000_00, Card: -44250_75, Fund: 60000_00,
  });
  expect(await netWorthOn(db, on)).toEqual({ assets: 195000_00, liabilities: 44250_75, net: 150749_25 });

  const report = await spendingByCategory(db, { from: "2027-02-01", to: "2027-02-28" });
  expect(report.total).toBe(-89250_75);
  expect(Object.fromEntries(report.categories.map((main) => [main.name, main.total]))).toEqual({
    Shopping: -60000_00, Housing: -25000_00, Household: -2000_00, "Food and lifestyle": -1500_75, Transport: -750_00,
  });

  const [{ bills, open, missing }] = await listBills(db, on);
  expect(bills[0]).toMatchObject({ paid: 20000_00, left: 43500_75, status: "part-paid" });
  expect([open.charged, missing]).toEqual([750_00, null]);

  // 1,35,000 less 44,250.75 on the card, less 999 for internet on the 25th.
  expect(await homeSummary(db, on)).toMatchObject({ bankAndCash: 135000_00, cardDues: 44250_75, plannedBeforeSalary: 999_00, safe: 89750_25, salaryDay: "2027-03-01" });
});
