import { addDays, addMonths, dayInMonth, monthOf, type Day } from "./dates";
import type { Paise } from "./money";

export type CardCycle = { start: Day; end: Day; due: Day };

/**
 * The bill a card swipe lands on. `billingDay` is the day the statement closes (inclusive),
 * `dueDay` is the first such day after it closes.
 */
export function cycleFor(day: Day, billingDay: number, dueDay: number): CardCycle {
  const month = monthOf(day);
  const endMonth = day <= dayInMonth(month, billingDay) ? month : addMonths(month, 1);
  const end = dayInMonth(endMonth, billingDay);
  const sameMonthDue = dayInMonth(endMonth, dueDay);
  return {
    start: addDays(dayInMonth(addMonths(endMonth, -1), billingDay), 1),
    end,
    due: sameMonthDue > end ? sameMonthDue : dayInMonth(addMonths(endMonth, 1), dueDay),
  };
}

export type BillStatus = "paid" | "part-paid" | "due" | "overdue";

/** `totalDue` and `paid` are positive amounts. */
export function billStatus(bill: { totalDue: Paise; paid: Paise; due: Day }, on: Day): BillStatus {
  if (bill.paid >= bill.totalDue) return "paid";
  if (on > bill.due) return "overdue";
  return bill.paid > 0 ? "part-paid" : "due";
}
