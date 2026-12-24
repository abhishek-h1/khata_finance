/**
 * Money is always a whole number of paise. Never store or add rupees as decimals.
 * Sign rule used everywhere: money INTO an account is positive, money OUT is negative.
 */
export type Paise = number;

/** "1,25,000.50" -> 12500050. Returns null when the text is not an amount. */
export function parseRupees(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, "").replace(/^(rs\.?|inr)/i, "");
  const match = /^([+-]?)(\d*)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match || (!match[2] && !match[3])) return null;
  const paise = Number(match[2] || "0") * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) return null;
  return match[1] === "-" && paise !== 0 ? -paise : paise;
}

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 12500050 -> "₹1,25,000.50"; whole rupees drop the ".00". Negatives use a true minus sign. */
export function formatPaise(paise: Paise, options: { plus?: boolean } = {}): string {
  const abs = Math.abs(paise);
  const rest = abs % 100;
  const text = "₹" + whole.format(Math.floor(abs / 100)) + (rest ? "." + String(rest).padStart(2, "0") : "");
  if (paise < 0) return "−" + text;
  return options.plus && paise > 0 ? "+" + text : text;
}

/** The text to put in an amount field: 12500050 -> "125000.50". Signs are dropped. */
export function toRupeeInput(paise: Paise): string {
  const abs = Math.abs(paise);
  const rest = abs % 100;
  return String(Math.floor(abs / 100)) + (rest ? "." + String(rest).padStart(2, "0") : "");
}

export function sum(values: Paise[]): Paise {
  return values.reduce((total, value) => total + value, 0);
}
