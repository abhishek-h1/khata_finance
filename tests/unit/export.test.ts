import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { expect, it } from "vitest";
import { createAccount, listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { saveStatement } from "@/lib/data/card-bills";
import { EXPORTED, NOT_EXPORTED, exportAll, importAll, parseBackup, transactionsCsv } from "@/lib/data/export";
import { netWorthOn, takeSnapshot } from "@/lib/data/net-worth";
import { createTransaction } from "@/lib/data/transactions";
import { createTransfer } from "@/lib/data/transfers";
import * as auth from "@/lib/db/auth-schema";
import * as schema from "@/lib/db/schema";
import { sameDatabase } from "@/lib/same-database";
import { download } from "@/lib/download";
import { testDb } from "../db";

async function filled() {
  const db = await testDb();
  const bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 100000, openingDate: "2027-01-01" });
  const card = await createAccount(db, { name: "Card", kind: "card", openingBalance: 0, openingDate: "2027-01-01", billingDay: 15, dueDay: 5 });
  const [food, fun] = (await listCategories(db)).find((main) => main.name === "Food and lifestyle")!.children;
  await createTransaction(db, {
    accountId: card, date: "2027-01-02", amount: -5050, kind: "expense", merchant: '=HYPERLINK("x")', note: "-late, night",
    splits: [{ categoryId: food.id, amount: -5000 }, { categoryId: fun.id, amount: -50 }],
  });
  await createTransfer(db, { fromAccountId: bank, toAccountId: card, amount: 2000, date: "2027-01-20", note: "" });
  await saveStatement(db, { accountId: card, periodEnd: "2027-01-16", totalDue: 5050, minimumDue: 0, dueDate: "2027-02-05" });
  await db.insert(schema.scenarios).values({ name: "New job" });
  await db.insert(schema.importLayouts).values({ accountId: bank, signature: "date|amount", mapping: { date: 0, flip: true } });
  await takeSnapshot(db, "2027-01-31");
  return db;
}

it("restores every table exactly, replacing the starter categories", async () => {
  const [from, to] = [await filled(), await testDb()];
  const backup = await exportAll(from);
  await importAll(to, parseBackup(JSON.stringify(backup)));
  const byText = (rows: unknown[]) => rows.map((row) => JSON.stringify(row)).sort();
  for (const table of EXPORTED) expect(byText(await to.select().from(table)), getTableName(table)).toEqual(byText(await from.select().from(table)));
  expect(await listAccounts(to, "2027-01-31")).toEqual(await listAccounts(from, "2027-01-31"));
  expect(await netWorthOn(to, "2027-01-31")).toEqual(await netWorthOn(from, "2027-01-31"));
  await expect(importAll(to, backup)).rejects.toThrow("already has data");
});

it("leaves the new database untouched when a backup is damaged", async () => {
  const [backup, to] = [await exportAll(await filled()), await testDb()];
  backup.tables.accounts.pop();
  await expect(importAll(to, backup)).rejects.toThrow();
  expect((await listCategories(to)).length).toBeGreaterThan(0);
  expect(await listAccounts(to, "2027-01-31")).toEqual([]);
  expect(() => parseBackup(JSON.stringify(backup).slice(0, -5))).toThrow("not a complete");
  expect(() => parseBackup(JSON.stringify({ ...backup, tables: { ...backup.tables, later: [] } }))).toThrow("newer version");
});

it("does not forget a table", () => {
  const names = (tables: unknown[]) => tables.filter((table) => is(table, PgTable)).map((table) => getTableName(table as PgTable)).sort();
  expect(names([...EXPORTED, ...NOT_EXPORTED, ...Object.values(auth)])).toEqual(names(Object.values(schema)));
});

it("writes one safe spreadsheet line for each part", async () => {
  const lines = (await transactionsCsv(await filled())).trim().split("\r\n");
  expect(lines).toHaveLength(5);
  expect(lines).toContain(`2027-01-02,"Card","'=HYPERLINK(""x"")","Food and lifestyle","Eating out",-50.00,expense,"'-late, night"`);
  expect(lines.filter((line) => line.includes(",-0.50,"))).toHaveLength(1);
  expect(lines.some((line) => line.startsWith('2027-01-20,"Bank"') && line.includes(',"","",-20.00,transfer,'))).toBe(true);
});

it("knows Neon's two addresses are one database", () => {
  const direct = "postgres://a:b@ep-one-1.region.aws.neon.tech/neondb?sslmode=require";
  expect(sameDatabase(direct, "postgresql://c:d@ep-one-1-pooler.region.aws.neon.tech/neondb")).toBe(true);
  expect(sameDatabase(direct, "postgres://a:b@ep-two-2.region.aws.neon.tech/neondb")).toBe(false);
  expect(sameDatabase(direct, "postgres://a:b@ep-one-1.region.aws.neon.tech/restore")).toBe(false);
});

it("sends a large file whole", async () => {
  const text = "₹1,234 ".repeat(100_000);
  expect(await download(text, "a.json", "application/json").text()).toBe(text);
});
