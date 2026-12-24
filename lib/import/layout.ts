import { maskNumbers, parseStatementAmount, parseStatementDate, type StatementRow } from "@/lib/domain/statement";
import { MAX_DESCRIPTION } from "@/lib/domain/import-form";
import type { Paise } from "@/lib/domain/money";

/** Which column holds what, counted from 0. */
export type Mapping = {
  date: number;
  description: number;
  reference?: number;
  debit?: number;
  credit?: number;
  amount?: number;
  /** A Dr/Cr marker next to a single amount column. */
  type?: number;
  balance?: number;
  /** A single amount column with no marker: true when its positive figures are money spent. */
  flip?: boolean;
};

export type Skipped = { line: number; reason: string };
export type Statement = { rows: StatementRow[]; skipped: Skipped[]; opening: Paise | null; closing: Paise | null };

/** Headings are short words. This keeps summary boxes such as "Payment due date\n5 Jan" out. */
const isHeading = (cell: string) => cell.length <= 40 && !/[\n\d₹]/.test(cell);

export function findHeader(cells: string[][]): number {
  return cells.findIndex((row) => {
    const headings = row.filter(isHeading);
    return headings.some((cell) => /date/i.test(cell)) && headings.some((cell) => /amount|amt|debit|credit|withdrawal|deposit/i.test(cell));
  });
}

export function guessMapping(header: string[]): Partial<Mapping> {
  const names = header.map((cell) => cell.toLowerCase());
  const taken = new Set<number>();
  const find = (pattern: RegExp, not?: RegExp) => {
    const index = names.findIndex((name, at) => !taken.has(at) && pattern.test(name) && !not?.test(name));
    if (index < 0) return undefined;
    taken.add(index);
    return index;
  };
  // Order matters: "Debit/Credit" must be claimed as the marker before debit and credit are looked for.
  const type = find(/debit\s*\/\s*credit|credit\s*\/\s*debit|dr\s*\/\s*cr|cr\s*\/\s*dr|^type$/);
  const guess: Partial<Mapping> = {
    type,
    date: find(/date/, /value/) ?? find(/date|\bdt\b/),
    description: find(/narration|description|details|particulars|remarks/),
    reference: find(/ref|chq|cheque/),
    balance: find(/balance/),
    debit: find(/debit|withdrawal/),
    credit: find(/credit|deposit/),
    amount: find(/amount|amt/),
  };
  return Object.fromEntries(Object.entries(guess).filter(([, column]) => column !== undefined));
}

export function signature(header: string[]): string {
  return header.map((cell) => cell.trim().toLowerCase()).join("|");
}

/** The signed amount of one line, or why it has none. */
function amountOf(line: string[], mapping: Mapping, accountKind: string): Paise | string {
  const cell = (column?: number) => (column === undefined ? "" : (line[column] ?? "").trim());
  const read = (text: string) => (text ? parseStatementAmount(text) : null);

  if (mapping.debit !== undefined || mapping.credit !== undefined) {
    // A blank or zero debit cell means "use the credit cell".
    const debit = read(cell(mapping.debit));
    if (debit) return -Math.abs(debit);
    const credit = read(cell(mapping.credit));
    if (credit) return Math.abs(credit);
    return "No amount on this line";
  }

  const text = cell(mapping.amount);
  const amount = read(text);
  if (!amount) return "No amount on this line";
  if (mapping.type !== undefined) {
    if (/^d/i.test(cell(mapping.type))) return -Math.abs(amount);
    if (/^c/i.test(cell(mapping.type))) return Math.abs(amount);
    return "Could not tell if money went in or out";
  }
  if (/\b(dr|cr)\.?$/i.test(text)) return amount;
  return (mapping.flip ?? accountKind === "card") ? -amount : amount;
}

/** How many neighbouring rows have balances that follow from each other in this order. */
const chained = (rows: StatementRow[]) =>
  rows.filter((row, index) => index > 0 && row.balance !== null && rows[index - 1].balance !== null && rows[index - 1].balance! + row.amount === row.balance).length;

/** Rows oldest first, plus every line that was left out and why. */
export function toRows(cells: string[][], headerIndex: number, mapping: Mapping, accountKind: string): Statement {
  const rows: StatementRow[] = [];
  const skipped: Skipped[] = [];
  cells.slice(headerIndex + 1).forEach((line, index) => {
    const skip = (reason: string) => skipped.push({ line: headerIndex + index + 2, reason });
    if (line.every((value) => !value.trim())) return skip("Blank line");
    const date = parseStatementDate(line[mapping.date] ?? "");
    if (!date) return skip("No date on this line");
    const amount = amountOf(line, mapping, accountKind);
    if (typeof amount === "string") return skip(amount);
    const reference = mapping.reference === undefined ? "" : maskNumbers(line[mapping.reference] ?? "");
    rows.push({
      date,
      amount,
      description: maskNumbers(line[mapping.description] ?? "").slice(0, MAX_DESCRIPTION),
      reference: reference || null,
      balance: mapping.balance === undefined ? null : parseStatementAmount(line[mapping.balance] ?? ""),
    });
  });

  // Some statements run newest first. Balances show the direction even when every row has the same date.
  const reversed = [...rows].reverse();
  const forwardFits = chained(rows);
  const backwardFits = chained(reversed);
  const newestFirst = backwardFits !== forwardFits ? backwardFits > forwardFits : rows.length > 1 && rows[0].date > rows[rows.length - 1].date;
  const ordered = (newestFirst ? reversed : rows).sort((a, b) => a.date.localeCompare(b.date));

  const first = ordered[0];
  const opening = first?.balance == null ? null : first.balance - first.amount;
  return { rows: ordered, skipped, opening, closing: ordered.at(-1)?.balance ?? null };
}
