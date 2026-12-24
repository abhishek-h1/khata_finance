import type { Metadata } from "next";
import { Amount, ButtonLink, EmptyState, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listRecurring, type RecurringItem } from "@/lib/data/recurring";
import { getDb } from "@/lib/db";
import { formatDay } from "@/lib/domain/dates";
import { FREQUENCIES } from "@/lib/domain/recurring";

export const metadata: Metadata = { title: "Repeating payments" };

export default async function RepeatingPage() {
  await requireUser();
  const items = await listRecurring(await getDb());
  const active = items.filter((item) => item.active);
  const paused = items.filter((item) => !item.active);

  return (
    <>
      <PageCover title="Repeating" action={<ButtonLink look="onCover" href="/bills/repeating/new">Add</ButtonLink>} />
      <PageBody>
        {items.length === 0 && (
          <EmptyState title="Nothing repeating yet" action={<ButtonLink href="/bills/repeating/new">Add repeating payment</ButtonLink>}>
            Add salary, rent, EMIs, SIPs and subscriptions.
          </EmptyState>
        )}
        {active.length > 0 && <Ledger title="Active">{active.map((item) => <Row key={item.id} item={item} />)}</Ledger>}
        {paused.length > 0 && (
          <details>
            <summary className="disclosure min-h-11 py-2 text-link">Paused ({paused.length})</summary>
            <Ledger title="Paused">{paused.map((item) => <Row key={item.id} item={item} />)}</Ledger>
          </details>
        )}
        <ButtonLink look="plain" href="/bills" className="justify-self-start">Back to bills</ButtonLink>
      </PageBody>
    </>
  );
}

function Row({ item }: { item: RecurringItem }) {
  return (
    <LedgerRow
      href={`/bills/repeating/${item.id}`}
      title={item.name}
      detail={`${FREQUENCIES[item.frequency]}, from ${formatDay(item.startDate)}`}
      value={item.kind === "transfer" ? <Amount value={Math.abs(item.amount)} className="text-ink-soft" /> : <Amount value={item.amount} plus colour={item.amount > 0} />}
    />
  );
}
