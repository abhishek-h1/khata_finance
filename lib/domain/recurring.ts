import { z } from "zod";
import { addDays, addMonths, dayInMonth, daysBetween, isDay, monthOf, type Day } from "./dates";
import { recurringInMonth, type Recurrence } from "./forecast";
import { parseRupees, type Paise } from "./money";

/** A payment counts as recorded when it is dated this close to the due date. */
export const RECORD_WINDOW_DAYS = 10;

export function recordWindow(dueDate: Day): { from: Day; to: Day } {
  return { from: addDays(dueDate, -RECORD_WINDOW_DAYS), to: addDays(dueDate, RECORD_WINDOW_DAYS) };
}

/** Every due date from `from` to `to`, both included. */
export function dueDates(item: Omit<Recurrence, "amount">, from: Day, to: Day): Day[] {
  const dayNumber = Number(item.startDate.slice(8));
  const dates: Day[] = [];
  const first = from > item.startDate ? from : item.startDate;
  for (let month = monthOf(first); month <= monthOf(to); month = addMonths(month, 1)) {
    if (!recurringInMonth({ ...item, amount: 1 }, month)) continue;
    const due = dayInMonth(month, dayNumber);
    if (due >= first && due <= to && (!item.endDate || due <= item.endDate)) dates.push(due);
  }
  return dates;
}

/** Same direction, and within a tenth of the usual amount. */
export const nearAmount = (usual: Paise, amount: Paise) => usual < 0 === amount < 0 && Math.abs(usual - amount) * 10 <= Math.abs(usual);

/**
 * Pairs due dates with entries that could be their payment, using each one once. Exact amounts go
 * first, then the closest dates. Gives back the positions in each list.
 */
export function pairDue(
  dues: { amount: Paise; dueDate: Day }[],
  entries: { amount: Paise; date: Day }[],
  fits: (due: number, entry: number) => boolean = (due, entry) => nearAmount(dues[due].amount, entries[entry].amount),
): { due: number; entry: number; exact: boolean }[] {
  const pairs = dues.flatMap(({ amount, dueDate }, due) =>
    entries.flatMap((one, entry) => {
      const gap = Math.abs(daysBetween(dueDate, one.date));
      return gap <= RECORD_WINDOW_DAYS && fits(due, entry) ? [{ due, entry, gap, exact: one.amount === amount }] : [];
    }),
  );
  pairs.sort((a, b) => Number(b.exact) - Number(a.exact) || a.gap - b.gap);
  const usedDues = new Set<number>();
  const usedEntries = new Set<number>();
  return pairs.flatMap(({ due, entry, exact }) => {
    if (usedDues.has(due) || usedEntries.has(entry)) return [];
    usedDues.add(due);
    usedEntries.add(entry);
    return [{ due, entry, exact }];
  });
}

export const FREQUENCIES = { monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" } as const;

const blankToNull = (value: unknown) => (value === undefined || value === "" ? null : value);
const amount = z.string().transform((value, context) => {
  const paise = parseRupees(value);
  if (paise === null || paise <= 0) {
    context.addIssue({ code: "custom", message: "Enter an amount above zero, such as 25,000" });
    return z.NEVER;
  }
  return paise;
});

export const recurringForm = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(80, "Keep the name under 80 characters"),
    kind: z.enum(["expense", "income", "transfer"]),
    amount,
    accountId: z.uuid("Pick an account"),
    toAccountId: z.preprocess(blankToNull, z.uuid("Pick an account").nullable()),
    categoryId: z.preprocess(blankToNull, z.uuid("Pick a category").nullable()),
    frequency: z.enum(["monthly", "quarterly", "yearly"]),
    startDate: z.string().refine(isDay, "Pick a date"),
    endDate: z.preprocess(blankToNull, z.string().refine(isDay, "Pick a date").nullable()),
    remindDaysBefore: z.coerce.number("Enter a number of days").int("Enter whole days").min(0, "Enter 0 to 30").max(30, "Enter 0 to 30"),
  })
  .superRefine((value, context) => {
    if (value.kind === "transfer") {
      if (!value.toAccountId) context.addIssue({ code: "custom", path: ["toAccountId"], message: "Pick the account the money goes to" });
      else if (value.toAccountId === value.accountId) context.addIssue({ code: "custom", path: ["toAccountId"], message: "Pick two different accounts" });
    }
    if (value.endDate && value.endDate < value.startDate) {
      context.addIssue({ code: "custom", path: ["endDate"], message: "The end date must be on or after the first due date" });
    }
  })
  .transform((value) => ({
    ...value,
    // Money coming in is positive. Spending and transfers leave the account.
    amount: value.kind === "income" ? value.amount : -value.amount,
    toAccountId: value.kind === "transfer" ? value.toAccountId : null,
  }));

export const recordForm = z.object({ amount, date: z.string().refine(isDay, "Pick a date") });
