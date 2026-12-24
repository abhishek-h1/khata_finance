import type { Metadata } from "next";
import { ButtonLink, EmptyState, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { lastUsedAccountId, recentMerchants } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { saveTransaction } from "../actions";
import { TransactionForm } from "../transaction-form";

export const metadata: Metadata = { title: "Add" };

export default async function NewTransactionPage() {
  await requireUser();
  const db = await getDb();
  const day = today();
  const [all, categories, merchants, lastUsed] = await Promise.all([
    listAccounts(db, day),
    listCategories(db),
    recentMerchants(db, 6),
    lastUsedAccountId(db),
  ]);
  const accounts = all.filter((account) => ["bank", "card", "cash", "wallet"].includes(account.kind)).map(({ id, name }) => ({ id, name }));

  return (
    <>
      <PageCover title="Add" />
      <PageBody>
        <ButtonLink look="plain" href="/transfers/new" className="justify-self-start">Move money between accounts</ButtonLink>
        {accounts.length === 0 ? (
          <EmptyState title="Add an account first" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            Spending and income are recorded against a bank, card, cash or wallet account.
          </EmptyState>
        ) : (
          <TransactionForm
            action={saveTransaction.bind(null, null)}
            accounts={accounts}
            categories={categories}
            merchants={merchants}
            initial={{ accountId: accounts.some((account) => account.id === lastUsed) ? lastUsed! : accounts[0].id, date: day }}
          />
        )}
      </PageBody>
    </>
  );
}
