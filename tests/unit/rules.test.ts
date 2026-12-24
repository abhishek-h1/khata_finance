import { expect, it } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { applyRule, createRule } from "@/lib/data/rules";
import { createTransaction, getTransaction } from "@/lib/data/transactions";
import { suggestPattern } from "@/lib/domain/merchant";
import { categoryFor } from "@/lib/domain/statement";
import { testDb } from "../db";

it.each([
  ["UPI-SWIGGY LIMITED-SWIGGY@YBL-HDFC0000001-701234567890-UPI", "swiggy limited"],
  ["NEFT CR-HDFC0000001-EXAMPLE TECH PVT LTD-XXXX1234", "example tech pvt ltd"],
  ["POS 416021XXXXXX1234 BIG BAZAAR", "big bazaar"],
  ["ATM WDL/EXAMPLE ROAD/XXXX9012", "example road"],
  ["000123456789 / 4455", ""],
])("suggests a rule from %s", (line, pattern) => expect(suggestPattern(line)).toBe(pattern));

it("lets the longest rule win and never overwrites a category", async () => {
  expect(categoryFor("SWIGGY INSTAMART", [{ pattern: "swiggy", categoryId: "a" }, { pattern: "swiggy instamart", categoryId: "b" }])).toBe("b");

  const db = await testDb();
  const accountId = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 0, openingDate: "2027-01-01" });
  const household = (await listCategories(db)).find((main) => main.name === "Household")!.children;
  const [groceries, electricity] = [household[0].id, household[1].id];
  const add = (merchant: string, categoryId: string | null, amount = -500) =>
    createTransaction(db, { accountId, date: "2027-01-02", amount, kind: "expense", merchant, splits: [{ categoryId, amount }] });
  const ids = [await add("SWIGGY ORDER", null), await add("SWIGGY ORDER", electricity), await add("SWIGGY ORDER", null, 500)];

  await expect(createRule(db, { pattern: " ab ", categoryId: groceries })).rejects.toThrow("at least 3");
  expect(await applyRule(db, await createRule(db, { pattern: "Swiggy", categoryId: groceries }))).toBe(1);
  const categories = await Promise.all(ids.map(async (id) => (await getTransaction(db, id))!.splits[0].categoryId));
  expect(categories).toEqual([groceries, electricity, null]);
});
