import { beforeEach, expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listBills, saveStatement } from "@/lib/data/card-bills";
import { listCategories } from "@/lib/data/categories";
import { forecastInput } from "@/lib/data/forecast";
import { homeSummary } from "@/lib/data/home";
import { previewImport, saveImport, undoImport } from "@/lib/data/imports";
import { createRecurring, linkRecurring, looksPaid, upcoming, type RecurringInput } from "@/lib/data/recurring";
import { spendingByCategory } from "@/lib/data/reports";
import { createTransaction, getTransaction } from "@/lib/data/transactions";
import { convertToTransfer } from "@/lib/data/transfers";
import type { Db } from "@/lib/db";
import { importBatches, transactions, transactionSplits, transfers } from "@/lib/db/schema";
import type { Decision } from "@/lib/domain/import-form";
import { isCardBillPayment, isCardPaymentReceived } from "@/lib/domain/merchant";
import type { StatementRow } from "@/lib/domain/statement";
import { testDb } from "../db";

let db: Db;
let bank: string;
let card: string;
let fund: string;
const openingDate = "2027-01-01";
beforeEach(async () => {
  db = await testDb();
  bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 100000_00, openingDate });
  card = await createAccount(db, { name: "Card", kind: "card", openingBalance: -20000_00, openingDate, billingDay: 15, dueDay: 5 });
  fund = await createAccount(db, { name: "Fund", kind: "investment", openingBalance: 0, openingDate });
});

const row = (date: string, amount: number, description = "ROW"): StatementRow => ({ date, amount, description, reference: null, balance: null });
const auto: Decision = { action: "auto", categoryId: null, transferWith: null };
const run = (accountId: string, rows: StatementRow[], decisions: Decision[]) => saveImport(db, { accountId, fileName: "a.csv", rows, opening: null, closing: null, decisions });
const repeat = (over: Partial<RecurringInput>) => createRecurring(db, { name: "Rent", kind: "expense", amount: -25000_00, accountId: bank, startDate: "2027-02-22", ...over });
const spend = (accountId: string, date: string, amount: number) => createTransaction(db, { accountId, date, amount, kind: "expense", merchant: "x", splits: [{ categoryId: null, amount }] });
const values = async () => Object.fromEntries((await listAccounts(db, "2027-02-28")).map((account) => [account.name, account.value / 100]));
const spent = async () => (await spendingByCategory(db, { from: "2027-02-01", to: "2027-02-28" })).total / 100;
const everything = async () => [await db.select().from(transactions), await db.select().from(transactionSplits), await db.select().from(transfers)];
const lastBatch = async () => (await db.select().from(importBatches)).at(-1)!.id;

it("counts an imported salary, rent and SIP once", async () => {
  const salary = await repeat({ name: "Salary", kind: "income", amount: 90000_00, startDate: "2027-02-01" });
  const rent = await repeat({});
  const sip = await repeat({ name: "SIP", kind: "transfer", amount: -10000_00, toAccountId: fund, startDate: "2027-02-12" });
  const before = await everything();
  const rows = [row("2027-02-01", 90000_00), row("2027-02-20", -25000_00), row("2027-02-13", -10000_00), row("2027-02-14", -300_00)];
  const preview = await previewImport(db, bank, rows);
  expect(preview.map((one) => one.repeating && [one.repeating.name, one.repeating.dueDate, one.repeating.exact])).toEqual([
    ["Salary", "2027-02-01", true], ["Rent", "2027-02-22", true], ["SIP", "2027-02-12", true], null,
  ]);
  await run(bank, rows, [salary, rent, sip, null].map((repeatingId) => ({ ...auto, repeatingId })));

  // 1,00,000 + 90,000 - 25,000 - 10,000 - 300. Nothing else is due before March, and 20,000 is owed on the card.
  expect(await values()).toEqual({ Bank: 154700, Card: -20000, Fund: 10000 });
  expect(await homeSummary(db, "2027-02-21")).toMatchObject({ plannedBeforeSalary: 0, safe: 134700_00 });
  expect((await forecastInput(db, "2027-02-21")).details.stillDueThisMonth).toBe(0);
  expect(await spent()).toBe(-25300);
  expect((await run(bank, rows, rows.map(() => auto))).duplicate).toBe(4);

  expect(await undoImport(db, await lastBatch())).toBe("undone");
  expect(await everything()).toEqual(before);
});

it("suggests a repeating payment once, and only ticks an exact amount", async () => {
  await repeat({});
  const preview = await previewImport(db, bank, [row("2027-02-21", -24000_00), row("2027-02-19", -25000_00), row("2027-02-22", -9000_00)]);
  expect(preview.map((one) => one.repeating?.exact ?? null)).toEqual([null, true, null]);
  expect((await previewImport(db, bank, [row("2027-02-21", -24000_00)]))[0].repeating?.exact).toBe(false);
  await expect(run(bank, [row("2027-02-22", -9000_00)], [{ ...auto, repeatingId: await repeat({ name: "Other" }) }])).rejects.toThrow("Review again");
});

it("links entries that were already there, once", async () => {
  const housing = (await listCategories(db)).find((main) => main.name === "Housing")!.children[0].id;
  const rent = await repeat({ categoryId: housing });
  await repeat({ name: "SIP", kind: "transfer", amount: -10000_00, toAccountId: fund, startDate: "2027-02-12" });
  const paid = await spend(bank, "2027-02-20", -25000_00);
  const invested = await spend(bank, "2027-02-12", -10000_00);
  const found = await looksPaid(db, "2027-02-01", "2027-02-28");
  expect(found.map((one) => [one.item.name, one.entry.id])).toEqual([["SIP", invested], ["Rent", paid]]);
  for (const { item, dueDate, entry } of found) await linkRecurring(db, item.id, dueDate, entry.id);
  expect(await looksPaid(db, "2027-02-01", "2027-02-28")).toEqual([]);
  expect((await upcoming(db, "2027-02-01", "2027-02-28")).every((one) => one.recorded)).toBe(true);
  expect((await getTransaction(db, paid))!.splits).toMatchObject([{ categoryId: housing }]);
  expect(await values()).toEqual({ Bank: 65000, Card: -20000, Fund: 10000 });
  await expect(linkRecurring(db, rent, "2027-02-22", await spend(bank, "2027-02-21", -25000_00))).rejects.toThrow("already recorded");
});

it("treats a bill payment on a card statement as a transfer, not a refund", async () => {
  await saveStatement(db, { accountId: card, periodEnd: "2027-01-15", totalDue: 20000_00, minimumDue: 0, dueDate: "2027-02-05" });
  const before = await everything();
  await run(card, [row("2027-02-02", 20000_00, "PAYMENT RECEIVED THANK YOU"), row("2027-02-03", -5000_00)], [{ ...auto, movedWith: bank }, auto]);
  expect(await spent()).toBe(-5000);
  expect((await listBills(db, "2027-02-10"))[0].bills[0].status).toBe("paid");
  expect(await values()).toEqual({ Bank: 80000, Card: -5000, Fund: 0 });

  // The bank's own statement then finds the payment already there.
  const cardImport = await lastBatch();
  expect(await run(bank, [row("2027-02-01", -20000_00, "CC PAYMENT")], [auto])).toMatchObject({ added: 0, matched: 1 });
  expect(await undoImport(db, cardImport)).toBe("edited");
  expect(await undoImport(db, await lastBatch())).toBe("undone");
  expect(await undoImport(db, cardImport)).toBe("undone");
  expect(await everything()).toEqual(before);
});

it("repairs a payment that was imported as a refund, using the bank entry when there is one", async () => {
  const refund = await spend(card, "2027-02-02", 20000_00);
  await spend(bank, "2027-02-01", -20000_00);
  await convertToTransfer(db, refund, bank);
  expect(await spent()).toBe(0);
  expect(await values()).toEqual({ Bank: 80000, Card: 0, Fund: 0 });
  await convertToTransfer(db, await spend(card, "2027-02-20", 500_00), bank);
  expect(await values()).toEqual({ Bank: 79500, Card: 500, Fund: 0 });
});

it("knows a bill payment from a refund by its text", () => {
  for (const text of ["PAYMENT RECEIVED THANK YOU", "BBPS PMT", "Autopay received"]) expect(isCardPaymentReceived(text), text).toBe(true);
  for (const text of ["AMAZON", "PAYMENT REVERSAL", "Swiggy refund", "RAZORPAY PAYMENTS"]) expect(isCardPaymentReceived(text), text).toBe(false);
  for (const text of ["CC 0000XXXX1234 AUTOPAY SI-TAD", "UPI/cred.club@axisb", "IB BILLPAY CREDIT CARD"]) expect(isCardBillPayment(text), text).toBe(true);
  for (const text of ["UPI/LANDLORD", "CREDITED INTEREST", "ACCOUNT FEE"]) expect(isCardBillPayment(text), text).toBe(false);
});
