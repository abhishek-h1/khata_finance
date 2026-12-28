import type { Metadata } from "next";
import { Amount, ButtonLink, EmptyState, Ledger, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { expectedAround, listBills } from "@/lib/data/card-bills";
import { looksPaid, upcoming } from "@/lib/data/recurring";
import { getDb } from "@/lib/db";
import { addDays, formatDay, monthOf, today } from "@/lib/domain/dates";
import { shortName } from "@/lib/domain/merchant";
import { toRupeeInput } from "@/lib/domain/money";
import { RECORD_WINDOW_DAYS } from "@/lib/domain/recurring";
import { linkPayment, recordPayment } from "./actions";
import { CardSection } from "./card-section";
import { LinkForm } from "./link-form";
import { RecordForm } from "./record-form";

export const metadata: Metadata = { title: "Bills" };

export default async function BillsPage() {
  await requireUser();
  const day = today();
  const db = await getDb();
  const cards = await Promise.all(
    (await listBills(db, day)).map(async (card) => ({
      card,
      expected: card.missing ? await expectedAround(db, card.account, card.missing.cycle.end) : {},
    })),
  );
  // Recently missed payments stay listed until they are recorded.
  const due = (await upcoming(db, addDays(day, -RECORD_WINDOW_DAYS), addDays(day, 30))).filter(
    (row) => row.dueDate >= day || !row.recorded,
  );

  // The forecast counts everything due since the first of the month, so look back at least that far.
  const recent = addDays(day, -RECORD_WINDOW_DAYS);
  const monthStart = `${monthOf(day)}-01`;
  const paid = await looksPaid(db, monthStart < recent ? monthStart : recent, addDays(day, RECORD_WINDOW_DAYS));

  return (
    <>
      <PageCover title="Bills" action={<ButtonLink look="onCover" href="/bills/repeating">Repeating</ButtonLink>} />
      <PageBody>
        {cards.map(({ card, expected }) => <CardSection key={card.account.id} card={card} expected={expected} />)}
        {paid.length > 0 && (
          <Ledger title="Looks already paid">
            {paid.map(({ item, dueDate, entry }) => (
              <li key={`${item.id}-${dueDate}`} className="py-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}, due {formatDay(dueDate)}</span>
                    <span className="block text-[0.9375rem] break-words text-ink-soft">Your entry: {shortName(entry.merchant) || entry.note || "no name"}, {formatDay(entry.date)}</span>
                  </span>
                  <Amount value={entry.amount} plus />
                </div>
                <LinkForm action={linkPayment.bind(null, item.id, dueDate, entry.id)} name={item.name} />
              </li>
            ))}
          </Ledger>
        )}
        {due.length === 0 ? (
          <EmptyState title="Nothing due in the next 30 days" action={<ButtonLink href="/bills/repeating/new">Add repeating payment</ButtonLink>}>
            Add salary, rent, EMIs, SIPs and subscriptions once, then record each with a tap.
          </EmptyState>
        ) : (
          <Ledger title="Next 30 days">
            {due.map(({ item, dueDate, recorded }) => (
              <li key={`${item.id}-${dueDate}`} className="py-2">
                <div className="flex items-center justify-between gap-4">
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}</span>
                    <span className="block text-[0.9375rem] text-ink-soft">
                      {dueDate < day ? "Was due" : "Due"} {formatDay(dueDate)}
                      {recorded && " · Recorded"}
                    </span>
                  </span>
                  {item.kind === "transfer" ? (
                    <Amount value={Math.abs(item.amount)} className="text-ink-soft" />
                  ) : (
                    <Amount value={item.amount} plus colour={item.amount > 0} />
                  )}
                </div>
                {!recorded && (
                  <RecordForm
                    id={`${item.id}-${dueDate}`}
                    action={recordPayment.bind(null, item.id, dueDate)}
                    amount={toRupeeInput(item.amount)}
                    date={dueDate < day ? dueDate : day >= addDays(dueDate, -RECORD_WINDOW_DAYS) ? day : dueDate}
                  />
                )}
              </li>
            ))}
          </Ledger>
        )}
      </PageBody>
    </>
  );
}
