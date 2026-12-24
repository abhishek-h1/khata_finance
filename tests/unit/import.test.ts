import { expect, it } from "vitest";
import * as XLSX from "xlsx";
import { getLayout, saveLayout } from "@/lib/data/import-layouts";
import { createAccount } from "@/lib/data/accounts";
import { maskNumbers, parseStatementDate } from "@/lib/domain/statement";
import { findHeader, guessMapping, signature, toRows, type Mapping } from "@/lib/import/layout";
import { readCells } from "@/lib/import/read-file";
import { testDb } from "../db";

// Every row here is made up. Only the shapes follow the real statements.
const read = (cells: string[][], kind = "bank") => {
  const at = findHeader(cells);
  return toRows(cells, at, guessMapping(cells[at]) as Mapping, kind);
};
const text = (value: string) => new TextEncoder().encode(value).buffer as ArrayBuffer;

it("reads an Axis card CSV with a Debit/Credit marker, quoted commas and a footer", () => {
  const cells = readCells(text([
    "Name,Example",
    '"Payment Due Date\n5 Jan \'27","Total Amount Due\n₹ 1,500.00"',
    "Date,Transaction Details,,Amount (INR),Debit/Credit",
    "20 Dec '26,\"CAFE,EXAMPLE CITY\",,\"₹ 1,200.00\",Debit",
    "02 Dec '26,REFUND SHOP,,₹ 200.00,Credit",
    "** End of statement **,,,,",
  ].join("\n")), "axis.csv");
  const result = read(cells, "card");
  expect(result.rows.map((row) => [row.date, row.amount, row.description])).toEqual([
    ["2026-12-02", 20000, "REFUND SHOP"],
    ["2026-12-20", -120000, "CAFE,EXAMPLE CITY"],
  ]);
  expect(result.skipped).toEqual([{ line: 6, reason: "No date on this line" }]);
});

it("reads an HDFC account sheet: a row of stars, two-digit years and blank debit cells", () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Example Bank"],
    ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
    ["********", "**********", "*****", "*****", "*****", "*****", "*****"],
    ["01/12/26", "SALARY", "0001", "01/12/26", "", 5000, 6000],
    ["02/12/26", "UPI-SHOP-50100123456789", "000123456789012", "02/12/26", 250.5, "", 5749.5],
  ]);
  const book = { SheetNames: ["s"], Sheets: { s: sheet } };
  const result = read(readCells(XLSX.write(book, { type: "array", bookType: "xlsx" }), "hdfc.xlsx"));
  expect(result.rows.map((row) => [row.date, row.amount, row.reference])).toEqual([["2026-12-01", 500000, "0001"], ["2026-12-02", -25050, "XXXX9012"]]);
  expect(result.rows[1].description).toBe("UPI-SHOP-XXXX6789");
  expect([result.opening, result.closing]).toEqual([100000, 574950]);
});

it("reads an SBI account file, including newest first within one day", () => {
  const cells = readCells(text([
    "Date\tDetails\tRef No/Cheque No\tDebit\tCredit\tBalance",
    "02/12/2026\tSECOND\t\t100.00\t\t850.00",
    "02/12/2026\tFIRST\t\t50.00\t\t950.00",
  ].join("\n")), "sbi.xls");
  const result = read(cells);
  expect(result.rows.map((row) => row.description)).toEqual(["FIRST", "SECOND"]);
  expect([result.opening, result.closing]).toEqual([100000, 85000]);
});

it("flips a card's single unmarked amount column", () => {
  const cells = [["Date", "Description", "Amount"], ["05/12/2026", "SHOP", "100"]];
  expect(read(cells, "card").rows[0].amount).toBe(-10000);
  expect(toRows(cells, 0, { date: 0, description: 1, amount: 2, flip: false }, "card").rows[0].amount).toBe(10000);
});

it("reads apostrophe years and hides 11 digit account numbers", () => {
  expect(parseStatementDate("24 Dec '26")).toBe("2026-12-24");
  expect(maskNumbers("TRANSFER TO 12345678901 ref 998877")).toBe("TRANSFER TO XXXX8901 ref 998877");
});

it("remembers a corrected mapping", async () => {
  const db = await testDb();
  const id = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 0, openingDate: "2027-01-01" });
  const key = signature(["Date", "Details"]);
  await saveLayout(db, id, key, { date: 0, description: 1 });
  await saveLayout(db, id, key, { date: 1, description: 0 });
  expect(await getLayout(db, id, key)).toEqual({ date: 1, description: 0 });
});
