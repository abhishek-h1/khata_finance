import type { Metadata } from "next";
import { ButtonLink, EmptyState, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { listRules } from "@/lib/data/rules";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage() {
  await requireUser();
  const db = await getDb();
  const [categories, rules] = await Promise.all([listCategories(db), listRules(db)]);
  const accounts = (await listAccounts(db, today()))
    .filter((account) => account.kind === "bank" || account.kind === "card")
    .map(({ id, name, kind }) => ({ id, name, kind }));
  return (
    <>
      <PageCover title="Import" action={<ButtonLink look="onCover" href="/import/history">History</ButtonLink>} />
      <PageBody>
        {accounts.length === 0 ? (
          <EmptyState title="Add an account first" action={<ButtonLink href="/accounts/new">Add account</ButtonLink>}>
            A statement is read into a bank account or a card.
          </EmptyState>
        ) : (
          <ImportForm accounts={accounts} categories={categories} rules={rules.filter((rule) => !rule.archived)} />
        )}
      </PageBody>
    </>
  );
}
