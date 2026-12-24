/**
 * Dates are plain "YYYY-MM-DD" strings and months are "YYYY-MM" strings.
 * They compare correctly with < and >. Never pass them through local-time Date methods.
 */
export type Day = string;
export type Month = string;

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");

export function isDay(value: string): value is Day {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** Today in India, whatever time zone the server runs in. */
export function today(now: Date = new Date()): Day {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function addDays(day: Day, count: number): Day {
  return new Date(Date.parse(day + "T00:00:00Z") + count * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY_MS);
}

export function monthOf(day: Day): Month {
  return day.slice(0, 7);
}

export function addMonths(month: Month, count: number): Month {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + (number - 1) + count;
  return `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
}

/** The given day of a month, pulled back to the last day when the month is short. */
export function dayInMonth(month: Month, dayNumber: number): Day {
  const [year, number] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${pad(Math.min(dayNumber, last))}`;
}

/**
 * The salary-to-salary period containing a day. With startDay 28, 5 Jan 2027 falls in
 * 28 Dec 2026 to 27 Jan 2027. startDay 1 gives calendar months.
 */
export function periodFor(day: Day, startDay: number): { start: Day; end: Day } {
  const thisStart = dayInMonth(monthOf(day), startDay);
  const startMonth = day >= thisStart ? monthOf(day) : addMonths(monthOf(day), -1);
  return {
    start: dayInMonth(startMonth, startDay),
    end: addDays(dayInMonth(addMonths(startMonth, 1), startDay), -1),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDay(day: Day): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

export function formatMonth(month: Month): string {
  const [year, number] = month.split("-").map(Number);
  return `${MONTHS[number - 1]} ${year}`;
}
