import Link from "next/link";
import { Amount, ButtonLink, Ledger, LedgerRow } from "@/components/ui";
import type { Bill, CardBills } from "@/lib/data/card-bills";
import { addDays, formatDay } from "@/lib/domain/dates";
import { formatPaise, toRupeeInput } from "@/lib/domain/money";
import { saveBill } from "./actions";
import { BillForm } from "./bill-form";

export function statusText(bill: Bill): string {
  if (bill.totalDue === 0) return "Nothing to pay";
  if (bill.status === "paid") return "Paid";
  if (bill.status === "overdue") return `Overdue, ${formatPaise(bill.left)} left`;
  if (bill.status === "part-paid") return `Part paid, ${formatPaise(bill.left)} left`;
  return "Not paid yet";
}

/** One card on the Bills page: new charges, the latest bill, and any bill still to be entered. */
export function CardSection({ card: { account, open, missing, bills }, expected }: { card: CardBills; expected: Record<string, number> }) {
  const latest = bills[0];
  const page = `/bills/${account.id}`;
  return (
    <div className="grid gap-3">
      <Ledger title={account.name} action={<Link href={page} aria-label={`All bills for ${account.name}`} className="-my-1.5 flex min-h-11 items-center text-link">All bills</Link>}>
        <LedgerRow title={`New charges since ${formatDay(addDays(open.cycle.start, -1))}`} value={<Amount value={open.charged} />} />
        {latest && (
          <li className="py-2">
            <div className="flex items-center justify-between gap-4">
              <span className="min-w-0">
                <span className="block">Bill of {formatDay(latest.periodEnd)}</span>
                <span className="block text-[0.9375rem] text-ink-soft">
                  {latest.totalDue > 0 && `Due ${formatDay(latest.dueDate)} · `}
                  <span className={latest.status === "overdue" && latest.totalDue > 0 ? "font-semibold text-debit" : undefined}>{statusText(latest)}</span>
                </span>
              </span>
              <Amount value={latest.totalDue} />
            </div>
            {latest.left > 0 && !account.archived && (
              <ButtonLink className="mt-2" href={`/transfers/new?to=${account.id}&amount=${toRupeeInput(latest.left)}`}>Pay this bill</ButtonLink>
            )}
          </li>
        )}
      </Ledger>
      {missing && (
        <details>
          <summary className="disclosure min-h-11 py-2 text-link">Add the bill for {formatDay(missing.cycle.start)} to {formatDay(missing.cycle.end)}</summary>
          <BillForm
            id={account.id}
            action={saveBill.bind(null, account.id)}
            expected={expected}
            initial={{ billDate: missing.cycle.end, totalDue: null, minimumDue: "", dueDate: missing.cycle.due }}
            transactionsHref={`${page}#p-${missing.cycle.end}`}
          />
        </details>
      )}
    </div>
  );
}
