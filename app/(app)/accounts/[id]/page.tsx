import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Amount, Button, ButtonLink, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listValuations } from "@/lib/data/valuations";
import { getDb } from "@/lib/db";
import { formatDay, today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { AccountForm } from "../account-form";
import { archiveAccount, removeValue, saveAccount, saveRealBalance, saveValue } from "../actions";
import { BalanceForm } from "../balance-form";
import { ValueForm } from "../value-form";

export const metadata: Metadata = { title: "Edit account" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const all = z.uuid().safeParse(id).success ? await listAccounts(await getDb(), today(), { archived: true }) : [];
  const account = all.find((row) => row.id === id);
  if (!account) notFound();

  const owed = account.kind === "card" || account.kind === "loan";
  const typed = account.kind === "investment" || account.kind === "loan";
  const history = typed ? await listValuations(await getDb(), account.id) : [];
  const rupees = (paise: number | null) => (paise === null ? "" : (paise < 0 ? "-" : "") + toRupeeInput(paise));

  return (
    <>
      <PageCover title={account.name}>
        <p className="mt-4 text-on-cover-soft">{owed ? "You owe" : "Balance"}</p>
        <Amount value={owed && account.value !== 0 ? -account.value : account.value} className="text-4xl font-semibold" />
      </PageCover>
      <PageBody>
        {!account.archived && (
          <ButtonLink look="plain" className="justify-self-start" href={account.kind === "card" || account.kind === "loan" ? `/transfers/new?to=${account.id}` : `/transfers/new?from=${account.id}`}>
            {account.kind === "card" ? "Pay this card" : account.kind === "loan" ? "Pay this loan" : "Transfer money"}
          </ButtonLink>
        )}
        {!account.archived && !typed && <BalanceForm action={saveRealBalance.bind(null, account.id)} owed={owed} />}
        {!account.archived && typed && <ValueForm action={saveValue.bind(null, account.id)} owed={owed} today={today()} />}
        {history.length > 0 && (
          <Ledger title="Past values">
            {history.map((row) => (
              <LedgerRow
                key={row.id}
                title={formatDay(row.date)}
                value={
                  <span className="flex items-center gap-3">
                    <Amount value={owed && row.value !== 0 ? -row.value : row.value} />
                    <form action={removeValue.bind(null, account.id, row.id)}>
                      <Button type="submit" look="danger" aria-label={`Delete the value on ${formatDay(row.date)}`}>Delete</Button>
                    </form>
                  </span>
                }
              />
            ))}
          </Ledger>
        )}
        <AccountForm
          action={saveAccount.bind(null, account.id)}
          initial={{
            kind: account.kind,
            name: account.name,
            institution: account.institution ?? "",
            last4: account.last4 ?? "",
            openingBalance: rupees(owed && account.openingBalance !== 0 ? -account.openingBalance : account.openingBalance),
            openingDate: account.openingDate,
            billingDay: String(account.billingDay ?? ""),
            dueDay: String(account.dueDay ?? ""),
            creditLimit: rupees(account.creditLimit),
          }}
        />
        <form action={archiveAccount.bind(null, account.id, !account.archived)} className="grid justify-items-start gap-2 border-t border-rule pt-6">
          <p className="text-ink-soft">
            {account.archived ? "This account is hidden from totals." : "Archiving hides the account from totals but keeps its history."}
          </p>
          <Button type="submit" look={account.archived ? "plain" : "danger"}>{account.archived ? "Restore account" : "Archive account"}</Button>
        </form>
      </PageBody>
    </>
  );
}
