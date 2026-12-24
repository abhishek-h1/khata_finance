import { ChevronDown, ChevronLeft, ChevronRight, Gauge, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Amount, Button, ButtonLink, EmptyState, IconTile, Ledger, LedgerRow, PageBody, PageCover, SelectField, TextField } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { spendingByCategory } from "@/lib/data/reports";
import { getSettings } from "@/lib/data/settings";
import { uncategorised } from "@/lib/data/sort";
import { listTransactions, type TransactionRow } from "@/lib/data/transactions";
import { spendingTrend } from "@/lib/data/trends";
import { getDb } from "@/lib/db";
import { addDays, formatDay, isDay, periodFor, today } from "@/lib/domain/dates";
import { shortName } from "@/lib/domain/merchant";
import { Trends } from "./trends";

export const metadata: Metadata = { title: "Spending" };

type Params = { start?: string; q?: string; account?: string; category?: string; needs?: string };

export default async function SpendingPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireUser();
  const params = await searchParams;
  const db = await getDb();
  const day = today();
  const { monthStartDay } = await getSettings(db);
  const period = periodFor(params.start && isDay(params.start) ? params.start : day, monthStartDay);
  const uuid = (value?: string) => (z.uuid().safeParse(value).success ? value : undefined);
  const filter = {
    search: typeof params.q === "string" ? params.q.trim() : "",
    accountId: uuid(params.account),
    categoryId: uuid(params.category),
    needsCategory: params.needs === "1",
  };
  const filtered = Boolean(filter.search || filter.accountId || filter.categoryId || filter.needsCategory);

  const [report, rows, accounts, categories, trend, toSort] = await Promise.all([
    spendingByCategory(db, { from: period.start, to: period.end }),
    listTransactions(db, { from: period.start, to: period.end, ...filter }),
    listAccounts(db, day, { archived: true }),
    listCategories(db, { archived: true }),
    spendingTrend(db, period.start, monthStartDay, day),
    uncategorised(db),
  ]);
  // A transfer has two sides; list it once.
  const listed = rows.filter((row, index) => !row.transferId || rows.findIndex((other) => other.transferId === row.transferId) === index);
  const days = [...new Set(listed.map((row) => row.date))];
  const periodLink = (start: string) => `/spending?start=${start}`;
  const navClass = "flex min-h-11 items-center gap-1 rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25";

  return (
    <>
      <PageCover title="Spending" action={<ButtonLink look="onCover" href="/spending/new">Add</ButtonLink>}>
        <p className="mt-4 text-on-cover-soft">Spent, {formatDay(period.start)} to {formatDay(period.end)}</p>
        <Amount value={report.total === 0 ? 0 : -report.total} className="text-5xl font-semibold" />
        <nav aria-label="Period" className="mt-2 flex justify-between gap-4">
          <Link className={navClass} href={periodLink(periodFor(addDays(period.start, -1), monthStartDay).start)}><ChevronLeft aria-hidden size={18} />Previous</Link>
          <Link className={navClass} href={periodLink(addDays(period.end, 1))}>Next<ChevronRight aria-hidden size={18} /></Link>
        </nav>
      </PageCover>
      <PageBody>
        <ul className="divide-y divide-rule rounded-2xl bg-surface px-4">
          <LedgerRow icon={<IconTile tone="amber"><Gauge /></IconTile>} href="/budgets" title="Budgets" value={<ChevronRight aria-hidden size={18} className="text-ink-soft" />} />
          {toSort.groups.length > 0 && (
            <LedgerRow icon={<IconTile tone="violet"><Tag /></IconTile>} href="/spending/sort" title="Sort categories" value={<ChevronRight aria-hidden size={18} className="text-ink-soft" />} />
          )}
        </ul>
        {(report.categories.length > 0 || report.needsCategory !== 0) && (
          <Ledger title="By category">
            {report.categories.map((main) => (
              <li key={main.id}>
                <details>
                  <summary className="flex min-h-14 items-center justify-between gap-4 py-2">
                    <span className="flex items-center gap-2">
                      {main.name}
                      <ChevronDown aria-hidden size={18} className="text-ink-soft" />
                    </span>
                    <Amount value={-main.total} />
                  </summary>
                  <ul className="divide-y divide-rule border-t border-rule pl-4">
                    {main.children.map((child) => (
                      <LedgerRow key={child.id} href={`${periodLink(period.start)}&category=${child.id}`} title={child.name} value={<Amount value={-child.total} />} />
                    ))}
                  </ul>
                </details>
              </li>
            ))}
            {report.needsCategory !== 0 && (
              <LedgerRow href={`${periodLink(period.start)}&needs=1`} title="Needs a category" value={<Amount value={-report.needsCategory} />} />
            )}
          </Ledger>
        )}

        {!filtered && <Trends trend={trend} monthStartDay={monthStartDay} />}

        <details open={filtered}>
          <summary className="disclosure min-h-11 py-2 text-link">Search and filters</summary>
          <form action="/spending" className="grid gap-4 pt-2" key={JSON.stringify(params)}>
            <input type="hidden" name="start" value={period.start} />
            <TextField label="Search this period" name="q" type="search" defaultValue={filter.search} />
            <SelectField label="Account" name="account" defaultValue={filter.accountId ?? ""}>
              <option value="">All accounts</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </SelectField>
            <SelectField label="Category" name="category" defaultValue={filter.categoryId ?? ""}>
              <option value="">All categories</option>
              {categories.map((main) => (
                <optgroup key={main.id} label={main.name}>
                  <option value={main.id}>All of {main.name}</option>
                  {main.children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
                </optgroup>
              ))}
            </SelectField>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="needs" value="1" defaultChecked={filter.needsCategory} className="size-5" />
              Only those that need a category
            </label>
            <div className="flex gap-3">
              <Button type="submit">Show</Button>
              <ButtonLink look="plain" href={periodLink(period.start)}>Clear</ButtonLink>
            </div>
          </form>
        </details>

        {rows.length === 0 && (
          <EmptyState title={filtered ? "Nothing matches" : "Nothing in this period"}>
            {filtered ? "Clear the filters or try another period." : "Add a purchase, or look at another period."}
          </EmptyState>
        )}
        {days.map((date) => (
          <Ledger key={date} title={formatDay(date)}>
            {listed.filter((row) => row.date === date).map((row) => <Row key={row.id} row={row} />)}
          </Ledger>
        ))}
      </PageBody>
    </>
  );
}

function Row({ row }: { row: TransactionRow }) {
  if (row.transferId || row.kind === "adjustment") {
    const title = row.transfer ? `${row.transfer.from} to ${row.transfer.to}` : `Balance fix · ${row.accountName}`;
    return (
      <LedgerRow
        href={row.transferId ? `/transfers/${row.transferId}` : `/spending/${row.id}`}
        title={<span className="text-ink-soft">{title}</span>}
        detail={row.transferId ? "Transfer" : undefined}
        value={<Amount value={row.transferId ? Math.abs(row.amount) : row.amount} plus={!row.transferId} className="text-ink-soft" />}
      />
    );
  }
  const names = row.splits.map((split) => split.categoryName ?? "Needs a category").join(", ");
  const kind = row.kind === "income" ? "Income" : "Spending";
  return (
    <LedgerRow
      href={`/spending/${row.id}`}
      title={shortName(row.merchant) || row.splits[0]?.categoryName || kind}
      detail={`${names || kind} · ${row.accountName}`}
      value={<Amount value={row.amount} plus colour={row.amount > 0} />}
    />
  );
}
