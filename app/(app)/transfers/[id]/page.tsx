import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { getTransfer } from "@/lib/data/transfers";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { removeTransfer, saveTransfer } from "../actions";
import { TransferForm } from "../transfer-form";

export const metadata: Metadata = { title: "Edit transfer" };

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const db = await getDb();
  const transfer = z.uuid().safeParse(id).success ? await getTransfer(db, id) : null;
  if (!transfer) notFound();

  const [all, categories] = await Promise.all([listAccounts(db, today(), { archived: true }), listCategories(db)]);
  const accounts = all.filter((account) => !account.archived || account.id === transfer.fromAccountId || account.id === transfer.toAccountId);

  return (
    <>
      <PageCover title="Edit transfer" />
      <PageBody>
        <TransferForm
          action={saveTransfer.bind(null, transfer.id)}
          accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
          categories={categories}
          initial={{
            fromAccountId: transfer.fromAccountId,
            toAccountId: transfer.toAccountId,
            amount: toRupeeInput(transfer.amount),
            date: transfer.date,
            note: transfer.note,
            categoryId: transfer.categoryId ?? "",
          }}
        />
        <details className="border-t border-rule pt-4">
          <summary className="disclosure min-h-11 py-2 text-debit">Delete</summary>
          <form action={removeTransfer.bind(null, transfer.id)} className="grid justify-items-start gap-2 pt-2">
            <p className="text-ink-soft">Delete both sides of this transfer for good? This cannot be undone.</p>
            <Button type="submit" look="danger">Yes, delete it</Button>
          </form>
        </details>
      </PageBody>
    </>
  );
}
