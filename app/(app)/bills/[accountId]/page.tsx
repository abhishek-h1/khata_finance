import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Amount, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getAccount } from "@/lib/data/accounts";
import { cardBills, expectedAround, type Bill } from "@/lib/data/card-bills";
import { listTransactions } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { BILL_DATE_SLACK, type CardCycle } from "@/lib/domain/cards";
import { addDays, formatDay, today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { saveBill } from "../actions";
import { BillForm } from "../bill-form";
import { statusText } from "../card-section";

export const metadata: Metadata = { title: "Card bills" };

type Period = { start: string; end: string; bill?: Bill; open?: boolean; cycle?: CardCycle };

export default async function CardPage({ params }: { params: Promise<{ accountId: string }> }) {
  await requireUser();
  const { accountId } = await params;
  const db = await getDb();
  const account = z.uuid().safeParse(accountId).success ? await getAccount(db, accountId) : null;
  if (!account || account.kind !== "card" || !account.billingDay || !account.dueDay) notFound();

  const day = today();
  const { open, missing, bills } = await cardBills(db, account, day);
  // Banks can send the bill a few days before the billing day.
  const early = day >= addDays(open.cycle.end, -BILL_DATE_SLACK);
  const periods: Period[] = [
    { start: open.cycle.start, end: open.cycle.end, open: true },
    ...(missing ? [{ start: missing.cycle.start, end: missing.cycle.end, cycle: missing.cycle }] : []),
    ...bills.map((bill) => ({ start: bill.periodStart, end: bill.periodEnd, bill })),
  ].sort((a, b) => b.end.localeCompare(a.end));

  const sections = await Promise.all(
    periods.map(async (period) => ({
      ...period,
      rows: await listTransactions(db, { from: period.start, to: period.end, accountId: account.id }),
      expected: !period.open || early ? await expectedAround(db, account, period.end) : {},
    })),
  );

  return (
    <>
      <PageCover title={account.name} back="/bills" />
      <PageBody>
        {sections.map(({ start, end, bill, open: running, cycle, rows, expected }) => (
          <section key={end} id={`p-${end}`} className="grid gap-2">
            <div className="px-4">
              <h2 className="font-extrabold">{formatDay(start)} to {formatDay(end)}</h2>
              <p className="text-ink-soft">
                {running ? "Still running" : bill ? (
                  <>Bill <Amount value={bill.totalDue} /> · {statusText(bill)}</>
                ) : "Bill not entered"}
              </p>
            </div>
            {rows.length === 0 ? (
              <p className="px-4 text-ink-soft">No transactions.</p>
            ) : (
              <ul className="divide-y divide-rule overflow-hidden card px-4">
                {rows.map((row) => (
                  <LedgerRow
                    key={row.id}
                    href={row.transferId ? `/transfers/${row.transferId}` : `/spending/${row.id}`}
                    title={row.transfer ? `${row.transfer.from} to ${row.transfer.to}` : row.merchant || row.splits[0]?.categoryName || (row.kind === "adjustment" ? "Balance fix" : "Spending")}
                    detail={formatDay(row.date)}
                    value={<Amount value={row.amount} plus colour={row.amount > 0} />}
                  />
                ))}
              </ul>
            )}
            {(!running || early) && (
              <details>
                <summary className="disclosure min-h-11 py-2 text-link">{running ? "The bill has already arrived" : bill ? "Change this bill" : "Add this bill"}</summary>
                <BillForm
                  id={end}
                  action={saveBill.bind(null, account.id)}
                  expected={expected}
                  initial={{
                    billDate: running ? day : end,
                    totalDue: bill ? toRupeeInput(bill.totalDue) : null,
                    minimumDue: bill?.minimumDue ? toRupeeInput(bill.minimumDue) : "",
                    dueDate: bill?.dueDate ?? cycle?.due ?? open.cycle.due,
                  }}
                  transactionsHref={`#p-${end}`}
                />
              </details>
            )}
          </section>
        ))}
      </PageBody>
    </>
  );
}
