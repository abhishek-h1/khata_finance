import { expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { addToGoal, createGoal, listGoals } from "@/lib/data/goals";
import { listRules } from "@/lib/data/rules";
import { categoriseGroup, transferGroup, uncategorised } from "@/lib/data/sort";
import { createTransaction } from "@/lib/data/transactions";
import { spendingByCategory } from "@/lib/data/reports";
import { convertToTransfer } from "@/lib/data/transfers";
import { spendingTrend } from "@/lib/data/trends";
import { monthlyNeeded } from "@/lib/domain/goal";
import { shortName } from "@/lib/domain/merchant";
import { testDb } from "../db";

it("shortens bank lines and leaves typed names alone", () => {
  expect(shortName("UPI-EXAMPLE STORES-example@okbank-HDFC0000001-701234567890-UPI")).toBe("Example Stores");
  expect(shortName("Gift to mum")).toBe("Gift to mum");
});

it("sorts a whole name at once, remembers it and shows the change", async () => {
  const db = await testDb();
  const accountId = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 0, openingDate: "2026-01-01" });
  const groceries = (await listCategories(db)).find((main) => main.name === "Household")!.children[0].id;
  const add = (date: string, merchant: string, amount: number) =>
    createTransaction(db, { accountId, date, amount, kind: "expense", merchant, splits: [{ categoryId: null, amount }] });
  await add("2026-11-02", "UPI-EXAMPLE STORES-XXXX1111", -10000);
  await add("2026-12-02", "UPI-EXAMPLE STORES-XXXX2222", -30000);
  await add("2026-12-20", "Corner shop", -500);

  const { groups } = await uncategorised(db);
  expect(groups[0]).toMatchObject({ name: "Example Stores", count: 2, total: -40000 });
  expect(await categoriseGroup(db, { key: groups[0].key, kind: "expense", categoryId: groceries, remember: true })).toBe(2);
  expect((await listRules(db)).map((rule) => rule.pattern)).toEqual(["example stores"]);

  // Both sides stop on the 10th, so the purchase on the 20th is not counted.
  const trend = await spendingTrend(db, "2026-12-01", 1, "2026-12-10");
  expect(trend.periods.slice(-2).map((period) => period.spent)).toEqual([10000, 30500]);
  expect(trend.changes).toEqual([expect.objectContaining({ name: "Household", change: 20000 })]);
});

it("turns a purchase into an investment without changing the bank balance", async () => {
  const db = await testDb();
  const open = (name: string, kind: "bank" | "investment") => createAccount(db, { name, kind, openingBalance: 0, openingDate: "2026-01-01" });
  const [bank, funds] = [await open("Bank", "bank"), await open("Funds", "investment")];
  const id = await createTransaction(db, { accountId: bank, date: "2026-12-05", amount: -20000, kind: "expense", merchant: "SIP", splits: [{ categoryId: null, amount: -20000 }] });

  await convertToTransfer(db, id, funds);
  const balances = (await listAccounts(db, "2026-12-31")).map((account) => [account.name, account.value]);
  expect(Object.fromEntries(balances)).toEqual({ Bank: -20000, Funds: 20000 });
  expect((await spendingByCategory(db, { from: "2026-12-01", to: "2026-12-31" })).total).toBe(0);
  await expect(convertToTransfer(db, id, funds)).rejects.toThrow("Only money you spent");
});

it("moves a whole group of SIPs at once", async () => {
  const db = await testDb();
  const open = (name: string, kind: "bank" | "investment") => createAccount(db, { name, kind, openingBalance: 0, openingDate: "2026-01-01" });
  const [bank, funds] = [await open("Bank", "bank"), await open("Funds", "investment")];
  for (const date of ["2026-11-05", "2026-12-05"]) {
    await createTransaction(db, { accountId: bank, date, amount: -20000, kind: "expense", merchant: "SIP", splits: [{ categoryId: null, amount: -20000 }] });
  }
  expect(await transferGroup(db, { key: "sip", toAccountId: funds, categoryId: null })).toBe(2);
  expect((await listAccounts(db, "2026-12-31")).find((account) => account.id === funds)!.value).toBe(40000);
  expect((await uncategorised(db)).groups).toEqual([]);
});

it("adds up what is set aside and never goes below zero", async () => {
  expect(monthlyNeeded(100000, 10000, "2026-12", "2027-02")).toBe(30000);
  const db = await testDb();
  const id = await createGoal(db, { name: "Trip", target: 100000, targetMonth: null });
  await addToGoal(db, id, 5000, "2026-12-01");
  await expect(addToGoal(db, id, -6000, "2026-12-02")).rejects.toThrow("more than");
  expect((await listGoals(db))[0].saved).toBe(5000);
});
