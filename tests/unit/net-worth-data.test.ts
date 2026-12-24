import { expect, it } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { netWorthHistory, netWorthOn, takeSnapshot } from "@/lib/data/net-worth";
import { createTransfer } from "@/lib/data/transfers";
import { deleteValuation, listValuations, setValuation } from "@/lib/data/valuations";
import { testDb } from "../db";

it("adds later money to a typed value, subtracts loans and keeps one record a day", async () => {
  const db = await testDb();
  const account = (name: string, kind: "bank" | "investment" | "loan", openingBalance = 0) =>
    createAccount(db, { name, kind, openingBalance, openingDate: "2027-01-01" });
  const bank = await account("Bank", "bank", 100000);
  const fund = await account("Fund", "investment");
  const loan = await account("Loan", "loan");

  await setValuation(db, fund, "2027-01-10", 50000);
  await setValuation(db, loan, "2027-01-10", -30000);
  expect((await netWorthOn(db, "2027-01-10")).net).toBe(120000);

  await createTransfer(db, { fromAccountId: bank, toAccountId: fund, amount: 10000, date: "2027-01-12", note: "" });
  expect(await netWorthOn(db, "2027-01-12")).toEqual({ assets: 150000, liabilities: 30000, net: 120000 });

  await takeSnapshot(db, "2027-01-12");
  await setValuation(db, fund, "2027-01-12", 70000);
  await takeSnapshot(db, "2027-01-12");
  expect(await netWorthHistory(db)).toEqual([{ date: "2027-01-12", assets: 160000, liabilities: 30000 }]);

  await deleteValuation(db, fund, (await listValuations(db, fund))[0].id);
  expect((await netWorthOn(db, "2027-01-12")).net).toBe(120000);
});
