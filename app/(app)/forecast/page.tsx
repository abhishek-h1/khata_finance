import type { Metadata } from "next";
import Link from "next/link";
import { Amount, Button, ButtonLink, EmptyState, Ledger, LedgerRow, Notice, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { forecastInput, type RecurringLine } from "@/lib/data/forecast";
import { listScenarios } from "@/lib/data/scenarios";
import { getDb } from "@/lib/db";
import { formatMonth, today } from "@/lib/domain/dates";
import { formatPaise, sum } from "@/lib/domain/money";
import { FREQUENCIES } from "@/lib/domain/recurring";
import { compare } from "@/lib/domain/scenario";
import { LazyChart } from "./lazy-chart";
import { switchScenario } from "./scenarios/actions";

export const metadata: Metadata = { title: "Forecast" };

/** A forecast is an estimate, so paise only add noise. */
const whole = (paise: number) => Math.round(paise / 100) * 100;

const GROUPS: { group: RecurringLine["group"]; title: string }[] = [
  { group: "income", title: "Income" },
  { group: "fixed", title: "Fixed costs" },
  { group: "investment", title: "Investments" },
];

export default async function ForecastPage() {
  await requireUser();
  const db = await getDb();
  const [{ input, details, safetyAmount, hasMoneyAccounts }, scenarios] = await Promise.all([forecastInput(db, today()), listScenarios(db)]);

  if (!hasMoneyAccounts) {
    return (
      <>
        <PageCover title="Forecast" />
        <PageBody>
          <EmptyState title="Not enough to go on yet" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            Once your bank accounts and regular payments are in, this shows your balance for the next 12 months.
          </EmptyState>
        </PageBody>
      </>
    );
  }

  const { current, alone, together } = compare(input, scenarios);
  const { months, end, lowest } = together;
  const on = scenarios.some((scenario) => scenario.enabled && scenario.changes.length > 0);
  const table = [
    { id: "current", name: "Current pace", result: current },
    ...alone,
    ...(scenarios.filter((scenario) => scenario.enabled).length > 1 ? [{ id: "together", name: "All switched on", result: together }] : []),
  ];

  return (
    <>
      <PageCover title="Forecast">
        <p className="mt-4 text-on-cover-soft">In your bank and cash accounts by the end of {formatMonth(months[months.length - 1].month)}</p>
        <Amount value={whole(end)} className="hero-figure" />
        {on && <p className="text-on-cover-soft">With your switched-on scenarios</p>}
      </PageCover>
      <PageBody>
        <p>
          Lowest: <Amount value={whole(lowest.balance)} className="font-semibold" /> at the end of {formatMonth(lowest.month)}.
        </p>
        {lowest.balance < safetyAmount && (
          <Notice>
            {safetyAmount > 0 ? `That is below your safety amount of ${formatPaise(safetyAmount)}.` : "The balance runs below zero."}
          </Notice>
        )}
        <div>
          <LazyChart points={months.map((row, index) => ({ month: row.month, balance: row.closing, pace: on ? current.months[index].closing : undefined }))} lowest={lowest} safety={safetyAmount} />
          {on && <p className="text-[0.9375rem] text-ink-soft">Solid line: with scenarios. Dotted line: current pace.</p>}
        </div>

        <div className="grid justify-items-start gap-3">
          <div className="w-full">
            <Ledger title="What if">
              {scenarios.length === 0 && <li className="py-3 text-ink-soft">Try out a trip, a purchase or a rent rise without changing anything real.</li>}
              {scenarios.map((scenario) => (
                <li key={scenario.id} className="flex min-h-14 items-center justify-between gap-4 py-1">
                  <Link href={`/forecast/scenarios/${scenario.id}`} className="flex min-h-11 min-w-0 items-center text-link underline">{scenario.name}</Link>
                  <form action={switchScenario.bind(null, scenario.id, !scenario.enabled)}>
                    <Button type="submit" role="switch" aria-checked={scenario.enabled} aria-label={scenario.name} look={scenario.enabled ? "primary" : "plain"} className="min-w-16">
                      {scenario.enabled ? "On" : "Off"}
                    </Button>
                  </form>
                </li>
              ))}
            </Ledger>
          </div>
          <ButtonLink look="plain" href="/forecast/scenarios/new">New scenario</ButtonLink>
        </div>

        {scenarios.length > 0 && (
          <div className="card overflow-x-auto px-3 py-1">
          <table className="w-full text-[0.875rem] [&_td]:pl-3 [&_th+th]:pl-3">
            <caption className="pt-2 pb-1 text-left text-base font-extrabold">Compare</caption>
            <thead>
              <tr className="border-b border-rule text-right align-bottom">
                <th scope="col" className="py-1.5 text-left">Scenario</th>
                <th scope="col">After 12 months</th>
                <th scope="col">Difference</th>
                <th scope="col">Lowest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {table.map((row) => (
                <tr key={row.id} className="text-right align-top">
                  <th scope="row" className="py-2 pr-2 text-left font-normal">{row.name}</th>
                  <td><Amount value={whole(row.result.end)} /></td>
                  <td>{row.id === "current" ? "—" : <Amount value={whole(row.result.end - current.end)} plus colour />}</td>
                  <td>
                    <Amount value={whole(row.result.lowest.balance)} />
                    <span className="block text-ink-soft">{formatMonth(row.result.lowest.month)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}

        <div className="card overflow-x-auto px-3 py-1">
        <table className="w-full text-[0.875rem] [&_td]:pl-3 [&_th+th]:pl-3">
          <caption className="sr-only">Balance month by month</caption>
          <thead>
            <tr className="border-b border-rule text-right text-ink-soft">
              <th scope="col" className="py-1.5 text-left">Month</th>
              <th scope="col">{on ? "Current pace" : "Opening"}</th>
              <th scope="col">Change</th>
              <th scope="col">Closing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {months.map((row, index) => (
              <tr key={row.month} className="text-right">
                <th scope="row" className="py-2 text-left font-normal whitespace-nowrap">{formatMonth(row.month)}</th>
                <td><Amount value={whole(on ? current.months[index].closing : row.opening)} /></td>
                <td><Amount value={whole(row.change)} plus colour /></td>
                <td><Amount value={whole(row.closing)} className="font-semibold" /></td>
              </tr>
            ))}
          </tbody>
        </table>
          </div>

        <details>
          <summary className="disclosure min-h-11 py-2 text-link">How this is worked out</summary>
          <div className="grid gap-8 pt-2">
            <Ledger title={`Start of ${formatMonth(input.firstMonth)}`} total={input.startBalance}>
              <LedgerRow title="In bank and cash today" value={<Amount value={details.balanceNow} />} />
              <LedgerRow title="Repeating items still due this month" value={<Amount value={details.stillDueThisMonth} plus />} />
              <LedgerRow title="Usual spending for the rest of this month" value={<Amount value={details.usualRestOfMonth} />} />
            </Ledger>
            {GROUPS.map(({ group, title }) => {
              const lines = details.lines.filter((line) => line.group === group);
              return lines.length > 0 && (
                <Ledger key={group} title={title}>
                  {lines.map((line) => (
                    <LedgerRow key={line.id} href={`/bills/repeating/${line.id}`} title={line.name} detail={FREQUENCIES[line.frequency]} value={<Amount value={line.amount} plus />} />
                  ))}
                </Ledger>
              );
            })}
            <div className="grid gap-2">
              <Ledger title="Usual spending a month" total={sum(details.usual.map((line) => line.amount))}>
                {details.usual.map((line) => (
                  <LedgerRow
                    key={line.id ?? "none"}
                    href={`/spending?start=${details.sampleStart}&${line.id ? `category=${line.id}` : "needs=1"}`}
                    title={line.name}
                    value={<Amount value={line.amount} />}
                  />
                ))}
              </Ledger>
              <p className="text-ink-soft">
                {details.usualFromBudgets
                  ? "There are not three full months of history yet, so this comes from your budgets."
                  : "The average of the last three full months, without one-time purchases or repeating items."}{" "}
                {input.usualOnCards !== 0 && `${formatPaise(-input.usualOnCards)} of it goes on cards and leaves the bank a month later. `}
                <Link href="/budgets" className="flex min-h-11 w-fit items-center text-link underline">Budgets</Link>
              </p>
            </div>
            <Ledger title="Paid from the bank in the first month">
              <LedgerRow title="Owed on cards, and due to go on them this month" value={<Amount value={details.cardsOwed} />} />
              <LedgerRow title="Usual card spending for the rest of this month" value={<Amount value={input.cardDuesFirstMonth - details.cardsOwed} />} />
            </Ledger>
          </div>
        </details>
      </PageBody>
    </>
  );
}
