import { addMonths, monthOf, type Day, type Month } from "./dates";
import type { Paise } from "./money";

/**
 * All amounts follow the sign rule: income is positive, spending is negative.
 * The forecast is about cash in the bank, so card spending counts when the bill is paid.
 */
export type CategorySpend = { categoryId: string; month: Month; amount: Paise; oneTime: boolean };

/**
 * Average monthly spend per category over the last three full months, ignoring one-time items.
 * A month with no spend counts as zero. With under three months of history, `budgets` is used.
 * Leave out spending already covered by a recurring item, or it will be counted twice.
 */
export function usualSpending(input: {
  spends: CategorySpend[];
  currentMonth: Month;
  firstFullMonth: Month;
  budgets: Record<string, Paise>;
}): Record<string, Paise> {
  const months = [-3, -2, -1].map((offset) => addMonths(input.currentMonth, offset));
  if (input.firstFullMonth > months[0]) {
    return Object.fromEntries(Object.entries(input.budgets).map(([id, amount]) => [id, -Math.abs(amount)]));
  }
  const totals: Record<string, Paise> = {};
  for (const spend of input.spends) {
    if (spend.oneTime || !months.includes(spend.month)) continue;
    totals[spend.categoryId] = (totals[spend.categoryId] ?? 0) + spend.amount;
  }
  return Object.fromEntries(Object.entries(totals).map(([id, total]) => [id, Math.round(total / 3)]));
}

export type PlannedChange = {
  kind: "one_time" | "recurring";
  /** Signed: a trip is negative, a salary hike is positive. */
  amount: Paise;
  startMonth: Month;
  /** Recurring only, inclusive. */
  endMonth?: Month | null;
  /** Recurring only: yearly growth in basis points, 500 = 5%. Applied every 12 months. */
  yearlyGrowthBps?: number | null;
};

export function changeInMonth(change: PlannedChange, month: Month): Paise {
  if (change.kind === "one_time") return month === change.startMonth ? change.amount : 0;
  if (month < change.startMonth || (change.endMonth && month > change.endMonth)) return 0;
  const [startYear, startNumber] = change.startMonth.split("-").map(Number);
  const [year, number] = month.split("-").map(Number);
  const years = Math.floor(((year - startYear) * 12 + number - startNumber) / 12);
  return Math.round(change.amount * (1 + (change.yearlyGrowthBps ?? 0) / 10_000) ** years);
}

export type Recurrence = {
  amount: Paise;
  frequency: "monthly" | "quarterly" | "yearly";
  startDate: Day;
  endDate?: Day | null;
};

export function recurringInMonth(item: Recurrence, month: Month): Paise {
  const start = monthOf(item.startDate);
  if (month < start || (item.endDate && month > monthOf(item.endDate))) return 0;
  const [startYear, startNumber] = start.split("-").map(Number);
  const [year, number] = month.split("-").map(Number);
  const gap = (year - startYear) * 12 + number - startNumber;
  const every = { monthly: 1, quarterly: 3, yearly: 12 }[item.frequency];
  return gap % every === 0 ? item.amount : 0;
}

export type ForecastMonth = { month: Month; opening: Paise; change: Paise; closing: Paise };
export type Forecast = { months: ForecastMonth[]; end: Paise; lowest: { month: Month; balance: Paise } };

/**
 * Month-by-month closing balance.
 * `usualFromBank` leaves the bank in the month it is spent.
 * `usualOnCards` leaves it a month later, when the bill is due; `cardDuesFirstMonth` (negative or
 * zero) is what is already owed and is paid in the first month.
 */
export function forecast(input: {
  startBalance: Paise;
  firstMonth: Month;
  count?: number;
  recurring: Recurrence[];
  usualFromBank: Paise;
  usualOnCards: Paise;
  cardDuesFirstMonth: Paise;
  changes: PlannedChange[];
}): Forecast {
  const months: ForecastMonth[] = [];
  let balance = input.startBalance;
  for (let index = 0; index < (input.count ?? 12); index += 1) {
    const month = addMonths(input.firstMonth, index);
    let change = input.usualFromBank + (index === 0 ? input.cardDuesFirstMonth : input.usualOnCards);
    for (const item of input.recurring) change += recurringInMonth(item, month);
    for (const planned of input.changes) change += changeInMonth(planned, month);
    months.push({ month, opening: balance, change, closing: balance + change });
    balance += change;
  }
  const low = months.reduce((best, item) => (item.closing < best.closing ? item : best), months[0]);
  return { months, end: balance, lowest: { month: low.month, balance: low.closing } };
}
