import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Amount, Button, ButtonLink, Notice, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { getTransaction } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { formatDay, today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { makeTransfer, removeTransaction, saveTransaction } from "../actions";
import { TransactionForm } from "../transaction-form";
import { ConvertForm } from "./convert-form";

export const metadata: Metadata = { title: "Edit" };

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const db = await getDb();
  const transaction = z.uuid().safeParse(id).success ? await getTransaction(db, id) : null;
  if (!transaction) notFound();

  const { kind, splits } = transaction;
  const editable = !transaction.transferId && (kind === "expense" || kind === "income");
  const [all, tree] = await Promise.all([listAccounts(db, today(), { archived: true }), listCategories(db, { archived: true })]);
  const accounts = all.filter(
    (account) => account.id === transaction.accountId || (!account.archived && ["bank", "card", "cash", "wallet"].includes(account.kind)),
  );
  // Keep archived categories that this transaction already uses, or saving would drop them.
  const used = new Set(splits.map((split) => split.categoryId));
  const categories = tree.map((main) => {
    const children = main.children.filter((child) => !child.archived || used.has(child.id)).map((child) => ({ ...child, archived: false }));
    return { ...main, archived: main.archived && !children.some((child) => used.has(child.id)), children };
  });

  return (
    <>
      <PageCover title={editable ? "Edit" : "Details"} />
      <PageBody>
        {editable ? (
          <TransactionForm
            canSplit
            action={saveTransaction.bind(null, transaction.id)}
            accounts={accounts.map(({ id, name }) => ({ id, name }))}
            categories={categories}
            merchants={[]}
            initial={{
              kind: kind as "expense" | "income",
              accountId: transaction.accountId,
              date: transaction.date,
              amount: toRupeeInput(transaction.amount),
              merchant: transaction.merchant,
              note: transaction.note,
              refund: kind === "expense" && transaction.amount > 0,
              oneTime: transaction.oneTime,
              categoryId: splits.length === 1 ? (splits[0].categoryId ?? "") : "",
              splits: splits.length > 1 ? splits.map((split) => ({ categoryId: split.categoryId ?? "", amount: toRupeeInput(split.amount) })) : undefined,
            }}
          />
        ) : (
          <>
            <p><Amount value={transaction.amount} plus className="text-3xl font-semibold" /> on {formatDay(transaction.date)}</p>
            {transaction.transferId && (
              <>
                <Notice>Edit the transfer instead.</Notice>
                <ButtonLink href={`/transfers/${transaction.transferId}`} className="justify-self-start">Open transfer</ButtonLink>
              </>
            )}
            <ButtonLink look="plain" href="/spending" className="justify-self-start">Back to spending</ButtonLink>
          </>
        )}
        {kind === "expense" && transaction.amount < 0 && !transaction.transferId && (
          <details className="border-t border-rule pt-4">
            <summary className="disclosure min-h-11 py-2 text-link">This was an investment or transfer</summary>
            <p className="pt-2 text-ink-soft">It will stop counting as spending.</p>
            <ConvertForm
              accounts={all.filter((account) => !account.archived && account.id !== transaction.accountId).map(({ id, name, kind }) => ({ id, name, kind }))}
              categories={tree}
              save={makeTransfer.bind(null, transaction.id)}
            />
            <ButtonLink look="plain" href="/accounts/new" className="mt-3">Add an investment account</ButtonLink>
          </details>
        )}
        {kind === "expense" && transaction.amount > 0 && !transaction.transferId && all.find((account) => account.id === transaction.accountId)?.kind === "card" && (
          <details className="border-t border-rule pt-4">
            <summary className="disclosure min-h-11 py-2 text-link">This was a card bill payment</summary>
            <p className="pt-2 text-ink-soft">It will stop counting as a refund, and the bill will show it as paid.</p>
            <ConvertForm
              received
              accounts={all.filter((account) => !account.archived && ["bank", "cash", "wallet"].includes(account.kind)).map(({ id, name, kind }) => ({ id, name, kind }))}
              categories={tree}
              save={makeTransfer.bind(null, transaction.id)}
            />
          </details>
        )}
        {!transaction.transferId && (
          <details className="border-t border-rule pt-4">
            <summary className="disclosure min-h-11 py-2 text-debit">Delete</summary>
            <form action={removeTransaction.bind(null, transaction.id)} className="grid justify-items-start gap-2 pt-2">
              <p className="text-ink-soft">Delete this for good? This cannot be undone.</p>
              <Button type="submit" look="danger">Yes, delete it</Button>
            </form>
          </details>
        )}
      </PageBody>
    </>
  );
}
