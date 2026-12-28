import type { Paise } from "./money";

export const MIN_PATTERN = 3;

/** Words banks put around the name of who was paid. */
const NOISE = new Set([
  "upi", "neft", "imps", "rtgs", "pos", "ach", "nach", "ecs", "ecom", "atm", "nfs", "wdl", "dr", "cr", "p2a", "p2m", "p2p",
  "txn", "tfr", "trf", "transfer", "payment", "to", "by", "from",
]);

const isNoise = (word: string) =>
  NOISE.has(word) ||
  word.includes("@") || // UPI handle
  /^[a-z]{4}0[a-z0-9]{6}$/.test(word) || // IFSC code
  /\d{4,}/.test(word) || // long or masked number
  !/[a-z]{2}/.test(word);

/**
 * The name in a bank line, lower-cased, to use as a rule. It is always a piece of the line itself,
 * so the rule finds it again. Empty when nothing useful is left.
 */
export function suggestPattern(description: string): string {
  for (const part of description.toLowerCase().split(/[-/\\|:,;*_()]+/)) {
    const words = part.trim().split(/\s+/);
    const start = words.findIndex((word) => !isNoise(word));
    if (start < 0) continue;
    const end = words.findIndex((word, index) => index > start && isNoise(word));
    const name = words.slice(start, end < 0 ? undefined : end).join(" ");
    if (name.length >= MIN_PATTERN) return name;
  }
  return "";
}

/** Money out takes spending rules and money in takes income rules. A refund is left to the person. */
export function rulesFor<T extends { kind: string }>(amount: Paise, rules: T[]): T[] {
  return rules.filter((rule) => rule.kind === (amount < 0 ? "expense" : "income"));
}

const BANK_LINE = /^(upi|neft|imps|rtgs|pos|ach|nach|ecs|atm|nfs)\b/i;

/**
 * What to show for a long bank line: just the name in it. Anything a person typed is shown as it is.
 * Only for display. Rules and duplicate checks need the full text.
 */
export function shortName(merchant: string): string {
  if (!BANK_LINE.test(merchant)) return merchant;
  const name = suggestPattern(merchant);
  return name ? name.replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase()) : merchant;
}

/** Money in on a card statement that is the bill being paid, rather than a refund from a shop. */
export function isCardPaymentReceived(description: string): boolean {
  return /\b(payment|pymt|pmt|autopay|auto debit|bbps|billdesk|neft|imps|net ?banking)\b/i.test(description) && !/refund|revers|cashback|reward/i.test(description);
}

/** Money out of a bank account that pays a card bill. */
export function isCardBillPayment(description: string): boolean {
  return /credit card|\bcard (bill|payment|pymt)\b|\bcc\b.*(pay|bill)|\bcred\b/i.test(description) && !/refund|revers/i.test(description);
}
