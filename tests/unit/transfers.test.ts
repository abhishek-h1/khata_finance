import { beforeEach, expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { spendingByCategory } from "@/lib/data/reports";
import { createTransaction, fixBalance } from "@/lib/data/transactions";
import { createTransfer, deleteTransfer, getTransfer, linkAsTransfer, updateTransfer } from "@/lib/data/transfers";
import type { Db } from "@/lib/db";
import { netWorth } from "@/lib/domain/net-worth";
import { realBalance } from "@/lib/domain/transfer-form";
import { testDb } from "../db";

let db: Db;
let bank: string;
let card: string;
beforeEach(async () => {
  db = await testDb();
  bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 1000000, openingDate: "2027-01-01" });
  card = await createAccount(db, { name: "Card", kind: "card", openingBalance: -800000, openingDate: "2027-01-01" });
});

const values = async () => Object.fromEntries((await listAccounts(db, "2027-01-31")).map((account) => [account.name, account.value]));
const net = async () => netWorth(Object.values(await values())).net;
const payment = () => ({ fromAccountId: bank, toAccountId: card, amount: 500000, date: "2027-01-05", note: "" });

it("pays a card without changing spending or net worth, then edits and deletes both sides", async () => {
  const before = await net();
  const id = await createTransfer(db, payment());
  expect(await getTransfer(db, id)).toMatchObject({ kind: "card_payment", amount: 500000 });
  expect(await values()).toEqual({ Bank: 500000, Card: -300000 });
  expect(await net()).toBe(before);
  expect((await spendingByCategory(db, { from: "2027-01-01", to: "2027-01-31" })).total).toBe(0);

  await updateTransfer(db, id, { ...payment(), amount: 100000 });
  expect(await values()).toEqual({ Bank: 900000, Card: -700000 });
  await deleteTransfer(db, id);
  expect(await values()).toEqual({ Bank: 1000000, Card: -800000 });
  await expect(createTransfer(db, { ...payment(), toAccountId: bank })).rejects.toThrow("different");
});

it("links two recorded transactions only when they match", async () => {
  const add = (accountId: string, amount: number) =>
    createTransaction(db, { accountId, date: "2027-01-05", amount, kind: amount < 0 ? "expense" : "income", splits: [{ categoryId: null, amount }] });
  const out = await add(bank, -500);
  await expect(linkAsTransfer(db, out, await add(card, 400))).rejects.toThrow("equal");
  await expect(linkAsTransfer(db, out, await add(bank, 500))).rejects.toThrow("different");
  const into = await add(card, 500);
  expect(await getTransfer(db, await linkAsTransfer(db, out, into))).toMatchObject({ fromAccountId: bank, toAccountId: card });
  await expect(linkAsTransfer(db, out, into)).rejects.toThrow("already");
});

it("fixes a bank and a card to the typed balance", async () => {
  expect(await fixBalance(db, bank, realBalance("9,500", "bank")!, "2027-01-10")).toBe(true);
  expect(await fixBalance(db, card, realBalance("7,000", "card")!, "2027-01-10")).toBe(true);
  expect(await values()).toEqual({ Bank: 950000, Card: -700000 });
  expect(await fixBalance(db, bank, 950000, "2027-01-10")).toBe(false);
});
