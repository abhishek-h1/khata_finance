import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { getRecurring } from "@/lib/data/recurring";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { pauseRecurring, saveRecurring } from "../actions";
import { RecurringForm } from "../recurring-form";

export const metadata: Metadata = { title: "Edit repeating payment" };

export default async function RecurringPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const db = await getDb();
  const item = z.uuid().safeParse(id).success ? await getRecurring(db, id) : null;
  if (!item) notFound();

  const [all, categories] = await Promise.all([listAccounts(db, today(), { archived: true }), listCategories(db)]);
  const accounts = all.filter((account) => !account.archived || account.id === item.accountId || account.id === item.toAccountId);

  return (
    <>
      <PageCover title={item.name} />
      <PageBody>
        <RecurringForm
          action={saveRecurring.bind(null, item.id)}
          accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
          categories={categories}
          initial={{
            name: item.name,
            kind: item.kind,
            amount: toRupeeInput(item.amount),
            accountId: item.accountId,
            toAccountId: item.toAccountId ?? "",
            categoryId: item.categoryId ?? "",
            frequency: item.frequency,
            startDate: item.startDate,
            endDate: item.endDate ?? "",
            remindDaysBefore: String(item.remindDaysBefore),
          }}
        />
        <form action={pauseRecurring.bind(null, item.id, !item.active)} className="grid justify-items-start gap-2 border-t border-rule pt-6">
          <p className="text-ink-soft">{item.active ? "Pausing removes it from Bills but keeps what you recorded." : "This payment is paused."}</p>
          <Button type="submit" look={item.active ? "danger" : "plain"}>{item.active ? "Pause" : "Resume"}</Button>
        </form>
      </PageBody>
    </>
  );
}
