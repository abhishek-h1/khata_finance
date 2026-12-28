import { daysBetween, type Day } from "./dates";

/** Card bills are mentioned this many days before they are due, and again on the day. */
export const BILL_REMIND_DAYS = 3;

export type Reminder = { key: string; title: string; body: string; url: string };
type Bill = { id: string; name: string; dueDate: Day; paid: boolean };
type Repeating = { id: string; name: string; dueDate: Day; recorded: boolean; remindDaysBefore: number };

/**
 * What to say on `on`. "Soon" stays due until the day itself, so a day the job missed is made up the next day;
 * the key stops it going out twice. Titles show on a locked screen, so they never include an amount.
 */
export function dueReminders({ bills, recurring, on }: { bills: Bill[]; recurring: Repeating[]; on: Day }): Reminder[] {
  const waiting = [
    ...bills.filter((bill) => !bill.paid).map((bill) => ({ id: bill.id, name: `${bill.name} bill`, dueDate: bill.dueDate, before: BILL_REMIND_DAYS })),
    ...recurring.filter((item) => !item.recorded).map((item) => ({ id: item.id, name: item.name, dueDate: item.dueDate, before: item.remindDaysBefore })),
  ];
  return waiting
    .map((item) => ({ ...item, days: daysBetween(on, item.dueDate) }))
    .filter((item) => item.days === 0 || (item.days > 0 && item.days <= item.before))
    .sort((a, b) => a.days - b.days)
    .map(({ id, name, dueDate, days }) => ({
      key: `${id}|${dueDate}|${days === 0 ? "today" : "soon"}`,
      title: `${name} due ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}`,
      body: "Tap to open Bills.",
      url: "/bills",
    }));
}
