import { Amount, Ledger } from "@/components/ui";
import type { Trend } from "@/lib/data/trends";
import { formatDay, formatMonth, monthOf } from "@/lib/domain/dates";

/** One bar a month, each labelled, so nothing depends on colour or on reading an axis. */
export function Trends({ trend, monthStartDay }: { trend: Trend; monthStartDay: number }) {
  if (trend.periods.slice(0, -1).every((period) => period.spent === 0)) return null;
  // Months before the first purchase say nothing.
  const shown = trend.periods.slice(trend.periods.findIndex((period) => period.spent !== 0));
  const most = Math.max(...trend.periods.map((period) => period.spent), 1);
  return (
    <>
      <Ledger title="Month by month">
        {shown.map((period) => (
          <li key={period.start} className="grid gap-1.5 py-3">
            <div className="flex justify-between gap-4">
              <span>{monthStartDay === 1 ? formatMonth(monthOf(period.start)) : `From ${formatDay(period.start)}`}</span>
              <Amount value={period.spent} />
            </div>
            <div aria-hidden className="h-2 rounded-full bg-shade">
              <div className="h-2 rounded-full bg-link" style={{ width: `${Math.max(0, (period.spent / most) * 100)}%` }} />
            </div>
          </li>
        ))}
      </Ledger>
      {trend.changes.length > 0 && (
        <Ledger title={trend.partial ? "Compared with this point last month" : "Compared with the month before"}>
          {trend.changes.slice(0, 5).map((one) => (
            <li key={one.id} className="flex min-h-14 items-center justify-between gap-4 py-2">
              <span className="min-w-0 truncate">{one.name}</span>
              <span className="shrink-0">
                <Amount value={Math.abs(one.change)} /> {one.change > 0 ? "more" : "less"}
              </span>
            </li>
          ))}
        </Ledger>
      )}
    </>
  );
}
