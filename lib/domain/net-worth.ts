import type { Day } from "./dates";
import type { Paise } from "./money";

export type Movement = { date: Day; amount: Paise };
export type AccountForValue = {
  openingBalance: Paise;
  openingDate: Day;
  movements: Movement[];
  /** Only investments and loans have these. Value is signed: a loan is negative. */
  valuations?: { date: Day; value: Paise }[];
};

/**
 * What an account is worth at the end of a day. A typed-in valuation replaces everything up to
 * and including its date; later movements are added on top.
 */
export function accountValue(account: AccountForValue, on: Day): Paise {
  const latest = (account.valuations ?? [])
    .filter((valuation) => valuation.date <= on)
    .reduce<{ date: Day; value: Paise } | null>((best, v) => (!best || v.date >= best.date ? v : best), null);
  if (!latest && on < account.openingDate) return 0;
  return account.movements.reduce((total, movement) => {
    if (movement.date > on) return total;
    if (latest ? movement.date <= latest.date : movement.date < account.openingDate) return total;
    return total + movement.amount;
  }, latest ? latest.value : account.openingBalance);
}

/** Splits signed account values into what is owned and what is owed (both positive). */
export function netWorth(values: Paise[]): { assets: Paise; liabilities: Paise; net: Paise } {
  let assets = 0;
  let liabilities = 0;
  for (const value of values) {
    if (value >= 0) assets += value;
    else liabilities -= value;
  }
  return { assets, liabilities, net: assets - liabilities };
}

/** Cash left after unpaid cards and everything planned before the next salary. Inputs are positive. */
export function safeToSpend(input: { bankAndCash: Paise; cardDues: Paise; plannedBeforeSalary: Paise }): Paise {
  return input.bankAndCash - input.cardDues - input.plannedBeforeSalary;
}
