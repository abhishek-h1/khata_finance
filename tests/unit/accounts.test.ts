import { beforeEach, describe, expect, it } from "vitest";
import { createAccount, getAccount, listAccounts, setAccountArchived } from "@/lib/data/accounts";
import type { Db } from "@/lib/db";
import { categories, transactions, valuations } from "@/lib/db/schema";
import { seedCategories } from "@/lib/db/seed";
import { accountForm } from "@/lib/domain/account-form";
import { testDb } from "../db";

let db: Db;
beforeEach(async () => { db = await testDb(); });

const blank = { name: "Salary", kind: "bank", institution: "", last4: "", openingBalance: "1,000", openingDate: "2027-01-01", billingDay: "", dueDay: "", creditLimit: "" };

describe("account form", () => {
  it("stores what is owed as a negative amount", () => {
    const card = accountForm.parse({ ...blank, kind: "card", billingDay: "15", dueDay: "5", creditLimit: "2,00,000" });
    expect(card).toMatchObject({ openingBalance: -100000, billingDay: 15, dueDay: 5, creditLimit: 20000000 });
    expect(Object.is(accountForm.parse({ ...blank, kind: "loan", openingBalance: "0" }).openingBalance, 0)).toBe(true);
  });
  it("needs billing days for cards and drops them for banks", () => {
    expect(accountForm.safeParse({ ...blank, kind: "card" }).error?.issues.map((i) => i.path[0])).toEqual(["billingDay", "dueDay"]);
    expect(accountForm.parse({ ...blank, billingDay: "3" }).billingDay).toBeNull();
  });
  it("accepts a bank account when the card fields are not on the form", () => {
    const { name, kind, openingBalance, openingDate } = blank;
    expect(accountForm.parse({ name, kind, openingBalance, openingDate })).toMatchObject({ billingDay: null, dueDay: null, creditLimit: null, last4: null });
  });
  it.each([{ name: " " }, { last4: "12345" }, { openingBalance: "abc" }, { openingDate: "2027-02-30" }])("rejects %o", (bad) =>
    expect(accountForm.safeParse({ ...blank, ...bad }).success).toBe(false));
});

describe("account balances", () => {
  it("add transactions up to the chosen day", async () => {
    const id = await createAccount(db, accountForm.parse(blank));
    await db.insert(transactions).values([
      { accountId: id, date: "2027-01-02", amount: -25000, kind: "expense" },
      { accountId: id, date: "2027-02-01", amount: 50000, kind: "income" },
    ]);
    expect((await listAccounts(db, "2027-01-31"))[0].value).toBe(75000);
    expect((await listAccounts(db, "2027-02-01"))[0].value).toBe(125000);
    await db.insert(valuations).values({ accountId: id, date: "2027-01-31", value: 900000 });
    expect((await listAccounts(db, "2027-02-01"))[0].value).toBe(950000);
  });
  it("hide archived accounts but keep them", async () => {
    const id = await createAccount(db, accountForm.parse(blank));
    await setAccountArchived(db, id, true);
    expect(await listAccounts(db, "2027-01-31")).toHaveLength(0);
    expect(await listAccounts(db, "2027-01-31", { archived: true })).toHaveLength(1);
    expect((await getAccount(db, id))?.archived).toBe(true);
  });
});

it("adds the starter categories only once", async () => {
  const before = (await db.select().from(categories)).length;
  await seedCategories(db);
  expect(before).toBeGreaterThan(50);
  expect((await db.select().from(categories)).length).toBe(before);
});
