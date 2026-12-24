import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Amount, EmptyState, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { budgetsFor, spentIn } from "@/lib/data/budgets";
import { listCategories } from "@/lib/data/categories";
import { spendingByCategory } from "@/lib/data/reports";
import { getSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { budgetStatus, overallBudget } from "@/lib/domain/budget";
import { addDays, daysBetween, formatDay, isDay, monthOf, periodFor, today } from "@/lib/domain/dates";
import { formatPaise, type Paise } from "@/lib/domain/money";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  await requireUser();
  const { start } = await searchParams;
  const db = await getDb();
  const day = today();
  const { monthStartDay } = await getSettings(db);
  const period = periodFor(start && isDay(start) ? start : day, monthStartDay);
  const current = period.start <= day && day <= period.end;
  const [limits, report, mains] = await Promise.all([
    budgetsFor(db, monthOf(period.start)),
    spendingByCategory(db, { from: period.start, to: period.end }),
    listCategories(db),
  ]);
  const spending = mains.filter((main) => main.kind === "expense");
  const daysTotal = daysBetween(period.start, period.end) + 1;
  const daysPassed = Math.min(daysTotal, Math.max(0, daysBetween(period.start, day) + 1));
  const overall = overallBudget(spending, limits, (id) => spentIn(report, id));

  const rows = spending.flatMap((main) => [
    { id: main.id, name: main.name, sub: false },
    ...main.children.map((child) => ({ id: child.id, name: child.name, sub: true })),
  ]);
  const budgeted = rows.filter((row) => limits.has(row.id));
  const rest = rows.filter((row) => !limits.has(row.id));
  const navClass = "flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25";

  function Row({ id, name }: { id: string; name: string }) {
    const limit = limits.get(id)!;
    const spent = spentIn(report, id);
    const { left, state, perDayLeft } = budgetStatus({ limit, spent, daysPassed, daysTotal });
    return (
      <li>
        <Link href={`/budgets/${id}`} className="grid gap-1.5 py-3 hover:bg-shade">
          <span className="flex justify-between gap-4">
            <span>{name}</span>
            <span><Amount value={spent} /> of <Amount value={limit} /></span>
          </span>
          <Bar spent={spent} limit={limit} over={state === "over"} />
          <span className={state === "over" ? "font-semibold text-debit" : "text-ink-soft"}>{words(state, left, current ? perDayLeft : 0)}</span>
        </Link>
      </li>
    );
  }

  return (
    <>
      <PageCover title="Budgets" back="/spending">
        <p className="mt-4 text-on-cover-soft">{formatDay(period.start)} to {formatDay(period.end)}</p>
        {overall.limit > 0 && (
          <>
            <Amount value={overall.spent} className="text-4xl font-semibold" />
            <p className="text-on-cover-soft">spent of <Amount value={overall.limit} /> budgeted</p>
          </>
        )}
        <nav aria-label="Period" className="mt-2 flex justify-between gap-4">
          <Link className={navClass} href={`/budgets?start=${periodFor(addDays(period.start, -1), monthStartDay).start}`}><ChevronLeft aria-hidden size={18} />Previous</Link>
          <Link className={navClass} href={`/budgets?start=${addDays(period.end, 1)}`}>Next<ChevronRight aria-hidden size={18} /></Link>
        </nav>
      </PageCover>
      <PageBody>
        {budgeted.length === 0 ? (
          <EmptyState title="No budgets for this period">Pick a category below to set a monthly limit.</EmptyState>
        ) : (
          <Ledger title="Limits">{budgeted.map((row) => <Row key={row.id} id={row.id} name={row.name} />)}</Ledger>
        )}
        <details open={budgeted.length === 0}>
          <summary className="disclosure min-h-11 py-2 text-link">Add a budget</summary>
          <Ledger title="Categories">
            {rest.map((row) => (
              <LedgerRow key={row.id} href={`/budgets/${row.id}`} title={<span className={row.sub ? "pl-4" : "font-semibold"}>{row.name}</span>} />
            ))}
          </Ledger>
        </details>
      </PageBody>
    </>
  );
}

function words(state: "over" | "watch" | "fine", left: Paise, perDay: Paise): string {
  if (state === "over") return `Over by ${formatPaise(-left)}`;
  const rest = `${formatPaise(left)} left${perDay > 0 ? `, ${formatPaise(perDay - (perDay % 100))} a day` : ""}`;
  return state === "watch" ? `Spending fast. ${rest}` : `On track. ${rest}`;
}

/** Decoration only: the words beside it say the same thing. */
function Bar({ spent, limit, over }: { spent: Paise; limit: Paise; over: boolean }) {
  return (
    <span aria-hidden className="block h-1.5 bg-rule">
      <span className={`block h-full ${over ? "bg-debit" : "bg-link"}`} style={{ width: `${Math.min(100, (spent / limit) * 100)}%` }} />
    </span>
  );
}
