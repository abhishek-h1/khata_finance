import { expect, it } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { budgetsFor, removeBudget, setBudget, spentIn } from "@/lib/data/budgets";
import { listCategories } from "@/lib/data/categories";
import { spendingByCategory } from "@/lib/data/reports";
import { createTransaction } from "@/lib/data/transactions";
import { budgetStatus, overallBudget } from "@/lib/domain/budget";
import { testDb } from "../db";

const at = (spent: number) => budgetStatus({ limit: 30000, spent, daysPassed: 10, daysTotal: 30 }).state;

it("changes state exactly past each edge", () => {
  // A third of the month has passed: 10,000 is level, and 3,000 more is the 10% margin.
  expect([at(13000), at(13001), at(30000), at(30001)]).toEqual(["fine", "watch", "watch", "over"]);
  expect(budgetStatus({ limit: 30000, spent: 10000, daysPassed: 10, daysTotal: 30 })).toMatchObject({ left: 20000, perDayLeft: 1000 });
});

it("keeps old limits, counts money once and lets a refund lower spending", async () => {
  const db = await testDb();
  const accountId = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 0, openingDate: "2027-01-01" });
  const mains = await listCategories(db);
  const household = mains.find((main) => main.name === "Household")!;
  const groceries = household.children[0].id;
  const add = (amount: number) =>
    createTransaction(db, { accountId, date: "2027-02-02", amount, kind: "expense", splits: [{ categoryId: groceries, amount }] });
  await add(-9000);
  await add(1000);

  await setBudget(db, household.id, "2027-01", 50000);
  await setBudget(db, groceries, "2027-01", 20000);
  await setBudget(db, household.id, "2027-02", 60000);
  expect((await budgetsFor(db, "2027-01")).get(household.id)).toBe(50000);
  const limits = await budgetsFor(db, "2027-03");
  expect(limits.get(household.id)).toBe(60000);

  const report = await spendingByCategory(db, { from: "2027-02-01", to: "2027-02-28" });
  expect(spentIn(report, groceries)).toBe(8000);
  expect(overallBudget(mains, limits, (id) => spentIn(report, id))).toEqual({ limit: 60000, spent: 8000 });

  await removeBudget(db, household.id, "2027-03");
  expect((await budgetsFor(db, "2027-03")).has(household.id)).toBe(false);
  expect((await budgetsFor(db, "2027-02")).get(household.id)).toBe(60000);
  await expect(setBudget(db, mains.find((main) => main.kind === "income")!.id, "2027-01", 1)).rejects.toThrow("spending");
});
