import type { Paise } from "./money";

/** Quoted text. A leading =, +, - or @ gets an apostrophe, so a spreadsheet does not run it as a formula. */
export function csvText(value: string): string {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** -5050 -> "-50.50", a plain number a spreadsheet can add up. */
export function csvRupees(paise: Paise): string {
  const abs = Math.abs(paise);
  return `${paise < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}
