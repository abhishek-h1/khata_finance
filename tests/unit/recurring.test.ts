import { beforeEach, expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { createRecurring, getRecurring, recordRecurring, setRecurringActive, upcoming, type RecurringInput } from "@/lib/data/recurring";
import type { Db } from "@/lib/db";
import { transactions } from "@/lib/db/schema";
import { dueDates, recurringForm } from "@/lib/domain/recurring";
import { testDb } from "../db";

let db: Db;
let bank: string;
let fund: string;
beforeEach(async () => {
  db = await testDb();
  bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 10000000, openingDate: "2027-01-01" });
  fund = await createAccount(db, { name: "Fund", kind: "investment", openingBalance: 0, openingDate: "2027-01-01" });
});

const rent = (over: Partial<RecurringInput> = {}): RecurringInput => ({
  name: "Rent", kind: "expense", amount: -2500000, accountId: bank, frequency: "monthly", startDate: "2027-01-05", ...over,
});

it("finds due dates in short months, by frequency, with both ends and the end date", () => {
  const item = { frequency: "monthly" as const, startDate: "2027-01-31" };
  expect(dueDates(item, "2027-01-31", "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  expect(dueDates({ ...item, endDate: "2027-03-30" }, "2027-01-01", "2027-12-31")).toEqual(["2027-01-31", "2027-02-28"]);
  expect(dueDates(item, "2026-01-01", "2027-01-30")).toEqual([]);
  expect(dueDates({ frequency: "quarterly", startDate: "2027-01-10" }, "2027-01-01", "2027-12-31")).toEqual(["2027-01-10", "2027-04-10", "2027-07-10", "2027-10-10"]);
  expect(dueDates({ frequency: "yearly", startDate: "2028-02-29" }, "2028-01-01", "2030-12-31")).toEqual(["2028-02-29", "2029-02-28", "2030-02-28"]);
});

it("signs the amount from the type and checks the form", () => {
  const form = { name: "Pay", kind: "income", amount: "1,000", accountId: bank, frequency: "monthly", startDate: "2027-01-01", remindDaysBefore: "3" };
  expect(recurringForm.parse(form).amount).toBe(100000);
  expect(recurringForm.parse({ ...form, kind: "expense" }).amount).toBe(-100000);
  expect(recurringForm.safeParse({ ...form, kind: "transfer" }).success).toBe(false);
  expect(recurringForm.safeParse({ ...form, endDate: "2026-12-31" }).success).toBe(false);
});

it("records a changed amount once, without changing the item or next month", async () => {
  const id = await createRecurring(db, rent());
  await recordRecurring(db, id, "2027-01-05", { amount: 2600000, date: "2027-01-06" });
  expect((await listAccounts(db, "2027-01-31")).find((a) => a.id === bank)?.value).toBe(7400000);
  expect((await getRecurring(db, id))?.amount).toBe(-2500000);
  expect((await upcoming(db, "2027-01-01", "2027-02-28")).map((row) => row.recorded)).toEqual([true, false]);
  await expect(recordRecurring(db, id, "2027-01-05", { amount: 100, date: "2027-01-05" })).rejects.toThrow("already");
  await expect(recordRecurring(db, id, "2027-02-05", { amount: 100, date: "2027-03-20" })).rejects.toThrow("within 10 days");
});

it("records a SIP as a two-sided transfer, linked on the outgoing side only", async () => {
  const category = (await listCategories(db)).find((main) => main.kind === "investment")!.children[0].id;
  const id = await createRecurring(db, rent({ name: "SIP", kind: "transfer", amount: -500000, toAccountId: fund, categoryId: category }));
  await recordRecurring(db, id, "2027-01-05", { amount: 500000, date: "2027-01-05" });
  const rows = (await db.select().from(transactions)).sort((a, b) => a.amount - b.amount);
  expect(rows.map((row) => [row.accountId, row.amount, row.source, row.recurringItemId])).toEqual([
    [bank, -500000, "recurring", id],
    [fund, 500000, "recurring", null],
  ]);
});

it("hides paused items", async () => {
  const id = await createRecurring(db, rent());
  await setRecurringActive(db, id, false);
  expect(await upcoming(db, "2027-01-01", "2027-03-31")).toEqual([]);
});
