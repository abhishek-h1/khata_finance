import type { Db } from "@/lib/db";
import { addDays, daysBetween, periodFor, type Day } from "@/lib/domain/dates";
import { sum, type Paise } from "@/lib/domain/money";
import { spendingByCategory } from "./reports";

export type Trend = {
  /** Oldest first. Spending is positive here. */
  periods: { start: Day; end: Day; spent: Paise }[];
  /** Main categories that moved since the period before, biggest move first. Positive means more was spent. */
  changes: { id: string; name: string; change: Paise }[];
  /** True when the latest period is unfinished, so both sides stop at the same day. */
  partial: boolean;
};

export async function spendingTrend(db: Db, day: Day, monthStartDay: number, today: Day, count = 6): Promise<Trend> {
  const periods = [periodFor(day, monthStartDay)];
  while (periods.length < count) periods.unshift(periodFor(addDays(periods[0].start, -1), monthStartDay));
  const reports = await Promise.all(periods.map((period) => spendingByCategory(db, { from: period.start, to: period.end })));

  const [before, latest] = periods.slice(-2);
  const partial = today >= latest.start && today < latest.end;
  let previous = reports[count - 2];
  let current = reports[count - 1];
  if (partial) {
    const sameDay = addDays(before.start, daysBetween(latest.start, today));
    [previous, current] = await Promise.all([
      spendingByCategory(db, { from: before.start, to: sameDay < before.end ? sameDay : before.end }),
      spendingByCategory(db, { from: latest.start, to: today }),
    ]);
  }
  const names = new Map([...previous.categories, ...current.categories].map((main) => [main.id, main.name]));
  const spentOn = (report: typeof current, id: string) => -(report.categories.find((main) => main.id === id)?.total ?? 0);

  return {
    periods: periods.map((period, index) => ({ ...period, spent: sum([-reports[index].total]) })),
    changes: [...names]
      .map(([id, name]) => ({ id, name, change: spentOn(current, id) - spentOn(previous, id) }))
      .filter((one) => one.change !== 0)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change)),
    partial,
  };
}
