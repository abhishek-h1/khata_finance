import { FileUp, PiggyBank, Tag } from "lucide-react";
import type { Metadata } from "next";
import { AccountIcon } from "@/components/account-icon";
import Link from "next/link";
import { Amount, ButtonLink, EmptyState, IconTile, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts, type AccountWithValue } from "@/lib/data/accounts";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { sum } from "@/lib/domain/money";
import { netWorth } from "@/lib/domain/net-worth";

export const metadata: Metadata = { title: "Accounts" };

const GROUPS: { title: string; kinds: AccountWithValue["kind"][] }[] = [
  { title: "Bank and cash", kinds: ["bank", "cash", "wallet"] },
  { title: "Credit cards", kinds: ["card"] },
  { title: "Investments", kinds: ["investment"] },
  { title: "Loans", kinds: ["loan"] },
];

export default async function AccountsPage() {
  await requireUser();
  const all = await listAccounts(await getDb(), today(), { archived: true });
  const accounts = all.filter((account) => !account.archived);
  const archived = all.filter((account) => account.archived);
  const { assets, liabilities, net } = netWorth(accounts.map((account) => account.value));

  return (
    <>
      <PageCover title="Accounts" action={<ButtonLink look="onCover" href="/accounts/new">Add account</ButtonLink>}>
        {accounts.length > 0 && (
          <Link href="/net-worth" className="block">
            <p className="mt-4 text-on-cover-soft underline">Net worth</p>
            <Amount value={net} className="text-5xl font-semibold" />
            <p className="mt-1 text-on-cover-soft">
              <Amount value={assets} /> owned, <Amount value={liabilities} /> owed
            </p>
          </Link>
        )}
      </PageCover>
      <PageBody>
        {all.length === 0 && (
          <EmptyState title="No accounts yet" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            Add your bank accounts and credit cards first. Investments and loans can come later.
          </EmptyState>
        )}
        {GROUPS.map(({ title, kinds }) => {
          const group = accounts.filter((account) => kinds.includes(account.kind));
          return group.length > 0 && (
            <Ledger key={title} title={title} total={sum(group.map((account) => account.value))}>
              {group.map((account) => <Row key={account.id} account={account} />)}
            </Ledger>
          );
        })}
        {archived.length > 0 && (
          <details>
            <summary className="disclosure min-h-11 py-2 text-link">Archived accounts ({archived.length})</summary>
            <Ledger title="Archived">{archived.map((account) => <Row key={account.id} account={account} />)}</Ledger>
          </details>
        )}
        <Ledger title="More">
          <LedgerRow icon={<IconTile tone="amber"><PiggyBank /></IconTile>} href="/goals" title="Savings goals" />
          <LedgerRow icon={<IconTile tone="aqua"><FileUp /></IconTile>} href="/import" title="Import a statement" />
          <LedgerRow icon={<IconTile tone="violet"><Tag /></IconTile>} href="/categories" title="Manage categories" />
        </Ledger>
      </PageBody>
    </>
  );
}

function Row({ account }: { account: AccountWithValue }) {
  const detail = [account.institution, account.last4 && `ending ${account.last4}`].filter(Boolean).join(", ");
  return <LedgerRow icon={<AccountIcon kind={account.kind} />} href={`/accounts/${account.id}`} title={account.name} detail={detail} value={<Amount value={account.value} />} />;
}
