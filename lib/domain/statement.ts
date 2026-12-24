import { daysBetween, isDay, type Day } from "./dates";
import { parseRupees, type Paise } from "./money";

/** One row read from a bank or card statement, already following the sign rule. */
export type StatementRow = {
  date: Day;
  amount: Paise;
  description: string;
  reference: string | null;
  /** Balance printed after this row, when the statement has one. */
  balance: Paise | null;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads Indian day-first dates: 05/01/2027, 05-01-27, 5 Jan 2027, 05-Jan-27, 5 Jan '27, and ISO dates. */
export function parseStatementDate(text: string): Day | null {
  const value = text.trim();
  if (isDay(value.slice(0, 10))) return value.slice(0, 10);
  const match = /^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]{3,9})[\s/.,'’-]+(\d{4}|\d{2})(?!\d)/i.exec(value);
  if (!match) return null;
  const month = /^\d/.test(match[2]) ? Number(match[2]) : MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()) + 1;
  const year = match[3].length === 2 ? "20" + match[3] : match[3];
  const day = `${year}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return isDay(day) ? day : null;
}

/** Reads "1,234.50", "1,234.50 Dr", "1,234.50 CR" and "(1,234.50)". Dr and brackets are money out. */
export function parseStatementAmount(text: string): Paise | null {
  const value = text.trim();
  const marker = /\b(dr|cr)\.?$/i.exec(value)?.[1].toLowerCase();
  const bracketed = /^\(.*\)$/.test(value);
  const amount = parseRupees(value.replace(/\b(dr|cr)\.?$/i, "").replace(/[()]/g, ""));
  if (amount === null) return null;
  if (marker === "dr" || bracketed) return amount === 0 ? 0 : -Math.abs(amount);
  return marker === "cr" ? Math.abs(amount) : amount;
}

/** Hides anything that looks like an account or card number before a row is saved. */
export function maskNumbers(description: string): string {
  return description
    .replace(/\b(?:\d[ -]?){12,18}\d\b/g, (match) => "XXXX" + match.replace(/\D/g, "").slice(-4))
    // Some banks have account numbers of 9 to 12 digits, sometimes stuck to letters.
    .replace(/\d{9,}/g, (match) => "XXXX" + match.slice(-4))
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Stable identity for each row, so importing the same statement twice adds nothing.
 * Identical rows (two ₹20 fares on one day) get a running number so both are kept.
 */
export function fingerprints(accountId: string, rows: StatementRow[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const text = row.description.toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = [accountId, row.date, row.amount, row.reference ?? "", row.balance ?? "", text].join("|");
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return `${key}|${count}`;
  });
}

/** Opening balance plus every row must equal the closing balance. Returns the gap; 0 is correct. */
export function reconcile(opening: Paise, rows: StatementRow[], closing: Paise): Paise {
  return closing - rows.reduce((total, row) => total + row.amount, opening);
}

export type Existing = { id: string; date: Day; amount: Paise; fingerprint: string | null };
export type MatchResult =
  | { status: "duplicate"; transactionId: string }
  | { status: "match"; transactionId: string }
  | { status: "new" };

/**
 * Compares rows with what is already in the same account.
 * duplicate: imported before. match: a manual entry with the same amount within three days.
 * Closest dates are paired first and each existing entry is used once.
 */
export function matchRows(prints: string[], rows: StatementRow[], existing: Existing[]): MatchResult[] {
  const byPrint = new Map(existing.filter((e) => e.fingerprint).map((e) => [e.fingerprint, e.id]));
  const results: MatchResult[] = prints.map((print) => {
    const id = byPrint.get(print);
    return id ? { status: "duplicate", transactionId: id } : { status: "new" };
  });
  const pairs = rows.flatMap((row, index) =>
    results[index].status === "duplicate"
      ? []
      : existing
          .filter((e) => !e.fingerprint && e.amount === row.amount && Math.abs(daysBetween(e.date, row.date)) <= 3)
          .map((e) => ({ index, id: e.id, gap: Math.abs(daysBetween(e.date, row.date)) })),
  );
  pairs.sort((a, b) => a.gap - b.gap || a.index - b.index);
  const used = new Set<string>();
  for (const pair of pairs) {
    if (used.has(pair.id) || results[pair.index].status !== "new") continue;
    used.add(pair.id);
    results[pair.index] = { status: "match", transactionId: pair.id };
  }
  return results;
}

export type Rule = { pattern: string; categoryId: string };

/** First match wins by longest pattern, so "swiggy instamart" beats "swiggy". */
export function categoryFor(description: string, rules: Rule[]): string | null {
  const text = description.toLowerCase();
  const hits = rules.filter((rule) => rule.pattern.trim() && text.includes(rule.pattern.trim().toLowerCase()));
  hits.sort((a, b) => b.pattern.trim().length - a.pattern.trim().length);
  return hits[0]?.categoryId ?? null;
}
