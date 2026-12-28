import { ArrowLeftRight, CalendarClock, FileUp, Gauge, Settings, Tag, TrendingUp } from "lucide-react";
import Link from "next/link";
import { AccountIcon } from "@/components/account-icon";
import { Amount, ButtonLink, EmptyState, IconTile, Ledger, LedgerRow, PageBody, PageCover, QuickAction } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { homeSummary } from "@/lib/data/home";
import { getDb } from "@/lib/db";
import { formatDay, today } from "@/lib/domain/dates";
import { formatPaise } from "@/lib/domain/money";

export default async function HomePage() {
  await requireUser();
  const day = today();
  const home = await homeSummary(await getDb(), day);
  const short = home.safe < 0;
  // How the money in the bank splits up. Only drawn when there is enough to cover everything.
  const split = [
    { label: "Yours", amount: home.safe, colour: "bg-aqua" },
    { label: "Cards", amount: home.cardDues, colour: "bg-coral" },
    { label: "Bills due", amount: home.plannedBeforeSalary, colour: "bg-amber" },
  ].filter((part) => part.amount > 0);
  const salary = formatDay(home.salaryDay).replace(/ \d{4}$/, "");

  return (
    <>
      <PageCover
        title="Khata"
        action={<ButtonLink look="onCover" href="/settings" aria-label="Settings" className="w-11 px-0!"><Settings aria-hidden size={20} /></ButtonLink>}
      >
        {home.accounts.length > 0 && (
          <>
            <p className="mt-5 font-semibold text-on-cover-soft">{short ? "Not enough to cover what is planned" : "Safe to spend"}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <span className="figure hero-figure">{short ? `Short by ${formatPaise(-home.safe)}` : formatPaise(home.safe)}</span>
              <span className="text-on-cover-soft">until {salary}</span>
            </p>
            {!short && split.length > 0 && (
              <div className="mt-4">
                <div aria-hidden className="flex h-2 gap-1 overflow-hidden rounded-full">
                  {split.map((part) => <span key={part.label} className={`${part.colour} rounded-full`} style={{ flexGrow: part.amount }} />)}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 text-[0.875rem] text-on-cover-soft">
                  {split.map((part) => (
                    <li key={part.label} className="flex items-center gap-1.5">
                      <span aria-hidden className={`size-2 rounded-full ${part.colour}`} />
                      {part.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!home.hasRecurring && (
              <p className="mt-2">
                This figure is incomplete. <Link href="/bills/repeating/new" className="underline">Add your salary and rent</Link>.
              </p>
            )}
            <details className="mt-2">
              <summary className="disclosure min-h-11 px-0! py-2">How this is worked out</summary>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                <dt>In bank and cash</dt>
                <dd className="text-right"><Amount value={home.bankAndCash} /></dd>
                <dt>Less owed on cards</dt>
                <dd className="text-right"><Amount value={home.cardDues} /></dd>
                <dt>Less payments before {salary}</dt>
                <dd className="text-right"><Amount value={home.plannedBeforeSalary} /></dd>
                <dt className="border-t border-on-cover-soft pt-1 font-semibold">{short ? "Short by" : "Safe to spend"}</dt>
                <dd className="border-t border-on-cover-soft pt-1 text-right font-semibold"><Amount value={Math.abs(home.safe)} /></dd>
              </dl>
            </details>
          </>
        )}
      </PageCover>
      <PageBody>
        {home.accounts.length > 0 && (
          <nav aria-label="Shortcuts" className="-mt-1 grid grid-cols-4 gap-2.5">
            <QuickAction href="/transfers/new" label="Move money" tone="aqua"><ArrowLeftRight /></QuickAction>
            <QuickAction href="/import" label="Import" tone="violet"><FileUp /></QuickAction>
            <QuickAction href="/forecast" label="Forecast" tone="violet"><TrendingUp /></QuickAction>
            <QuickAction href="/budgets" label="Budgets" tone="amber"><Gauge /></QuickAction>
          </nav>
        )}
        {home.accounts.length === 0 && (
          <EmptyState title="Add your first account" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            Start with the bank account your salary comes into, then add your cards. Balances and forecasts build from there.
          </EmptyState>
        )}
        {short && (
          <Ledger title="What to look at">
            {home.planned.map((payment) => (
              <LedgerRow key={payment.key} icon={<IconTile tone="amber"><CalendarClock /></IconTile>} href="/bills" title={payment.name} detail={`Due ${formatDay(payment.date)}`} value={<Amount value={payment.amount} />} />
            ))}
            {home.cards.map((card) => (
              <LedgerRow key={card.id} icon={<AccountIcon kind="card" />} href={`/accounts/${card.id}`} title={card.name} detail="Owed on card" value={<Amount value={card.owed} />} />
            ))}
          </Ledger>
        )}
        {home.bills.length > 0 && (
          <Ledger title="Bills">
            {home.bills.map((bill) => (
              <LedgerRow
                key={bill.key}
                icon={<IconTile tone="amber"><CalendarClock /></IconTile>}
                href="/bills"
                title={bill.name}
                detail={bill.date < day ? <span className="text-debit">Overdue since {formatDay(bill.date)}</span> : `Due ${formatDay(bill.date)}`}
                value={<Amount value={bill.amount} />}
              />
            ))}
          </Ledger>
        )}
        {home.needsCategory.count > 0 && (
          <Ledger title="To sort out">
            <LedgerRow
              icon={<IconTile tone="violet"><Tag /></IconTile>}
              href="/spending/sort"
              title={home.needsCategory.count === 1 ? "1 entry needs a category" : `${home.needsCategory.count} entries need a category`}
            />
          </Ledger>
        )}
        {home.budgets.length > 0 && (
          <Ledger title="Budgets to watch">
            {home.budgets.map((budget) => (
              <LedgerRow
                key={budget.id}
                icon={<IconTile tone={budget.state === "over" ? "coral" : "amber"}><Gauge /></IconTile>}
                href="/budgets"
                title={budget.name}
                detail={budget.state === "over" ? <span className="text-debit">Over by {formatPaise(budget.spent - budget.limit)}</span> : `Spending fast. ${formatPaise(budget.limit - budget.spent)} left`}
                value={<><Amount value={budget.spent} /> of <Amount value={budget.limit} /></>}
              />
            ))}
          </Ledger>
        )}
        {home.accounts.length > 0 && (
          <Ledger title="Balances">
            {home.accounts.map((account) => (
              <LedgerRow key={account.id} icon={<AccountIcon kind={account.kind} />} href={`/accounts/${account.id}`} title={account.name} detail={account.institution} value={<Amount value={account.value} colour={account.kind === "card"} />} />
            ))}
          </Ledger>
        )}
      </PageBody>
    </>
  );
}
