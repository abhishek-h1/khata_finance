import type { Metadata } from "next";
import { Amount, ButtonLink, EmptyState, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts, type AccountWithValue } from "@/lib/data/accounts";
import { netWorthHistory } from "@/lib/data/net-worth";
import { listValuations } from "@/lib/data/valuations";
import { getDb } from "@/lib/db";
import { daysBetween, formatDay, today, type Day } from "@/lib/domain/dates";
import { sum } from "@/lib/domain/money";
import { netWorth } from "@/lib/domain/net-worth";
import { LazyChart } from "./lazy-chart";

export const metadata: Metadata = { title: "Net worth" };

const KINDS: Record<AccountWithValue["kind"], string> = {
  bank: "Bank accounts",
  cash: "Cash",
  wallet: "Wallets",
  investment: "Investments",
  card: "Credit cards",
  loan: "Loans",
};
const STALE_DAYS = 45;

/** How old a typed-in value is, in words. */
function age(date: Day | undefined, day: Day): string {
  if (!date) return "No value typed in yet. Add one.";
  const days = daysBetween(date, day);
  const text = days <= 0 ? "Updated today" : `Updated ${days} ${days === 1 ? "day" : "days"} ago`;
  return days > STALE_DAYS ? `${text}. Enter a new value.` : text;
}

export default async function NetWorthPage() {
  await requireUser();
  const db = await getDb();
  const day = today();
  const [accounts, history] = await Promise.all([listAccounts(db, day), netWorthHistory(db)]);
  const typed = accounts.filter((account) => account.kind === "investment" || account.kind === "loan");
  const updated = new Map(await Promise.all(typed.map(async (account) => [account.id, (await listValuations(db, account.id))[0]?.date] as const)));
  const { assets, liabilities, net } = netWorth(accounts.map((account) => account.value));
  const points = history.map((row) => ({ date: row.date, net: row.assets - row.liabilities }));

  return (
    <>
      <PageCover title="Net worth" back="/accounts">
        <Amount value={net} className="mt-4 block text-5xl font-semibold" />
        <p className="mt-1 text-on-cover-soft">
          <Amount value={assets} /> owned, <Amount value={liabilities} /> owed
        </p>
      </PageCover>
      <PageBody>
        {accounts.length === 0 && (
          <EmptyState title="No accounts yet" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            Add your accounts, investments and loans to see what you are worth.
          </EmptyState>
        )}
        {(Object.keys(KINDS) as AccountWithValue["kind"][]).map((kind) => {
          const group = accounts.filter((account) => account.kind === kind);
          return group.length > 0 && (
            <Ledger key={kind} title={KINDS[kind]} total={sum(group.map((account) => account.value))}>
              {group.map((account) => (
                <LedgerRow
                  key={account.id}
                  href={`/accounts/${account.id}`}
                  title={account.name}
                  detail={updated.has(account.id) ? <span className="whitespace-normal">{age(updated.get(account.id), day)}</span> : undefined}
                  value={<Amount value={account.value} />}
                />
              ))}
            </Ledger>
          );
        })}
        {points.length >= 2 && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Over time</h2>
            <LazyChart points={points} />
            <details>
              <summary className="disclosure min-h-11 py-2 text-link">Figures by date</summary>
              <Ledger title="Recorded">
                {[...points].reverse().map((point) => (
                  <LedgerRow key={point.date} title={formatDay(point.date)} value={<Amount value={point.net} />} />
                ))}
              </Ledger>
            </details>
          </section>
        )}
      </PageBody>
    </>
  );
}
