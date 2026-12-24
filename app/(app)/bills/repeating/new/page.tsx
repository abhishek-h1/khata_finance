import type { Metadata } from "next";
import { PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { saveRecurring } from "../actions";
import { RecurringForm } from "../recurring-form";

export const metadata: Metadata = { title: "Add repeating payment" };

export default async function NewRecurringPage() {
  await requireUser();
  const db = await getDb();
  const day = today();
  const [accounts, categories] = await Promise.all([listAccounts(db, day), listCategories(db)]);
  return (
    <>
      <PageCover title="Add repeating" />
      <PageBody>
        <RecurringForm
          action={saveRecurring.bind(null, null)}
          accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
          categories={categories}
          initial={{ kind: "expense", frequency: "monthly", startDate: day, remindDaysBefore: "3" }}
        />
      </PageBody>
    </>
  );
}
