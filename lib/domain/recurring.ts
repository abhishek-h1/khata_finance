import { z } from "zod";
import { addDays, addMonths, dayInMonth, isDay, monthOf, type Day } from "./dates";
import { recurringInMonth, type Recurrence } from "./forecast";
import { parseRupees } from "./money";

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
