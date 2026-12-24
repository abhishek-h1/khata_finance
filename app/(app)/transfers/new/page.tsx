import type { Metadata } from "next";
import { PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { parseRupees, toRupeeInput } from "@/lib/domain/money";
import { saveTransfer } from "../actions";
import { TransferForm } from "../transfer-form";

export const metadata: Metadata = { title: "Transfer" };

export default async function NewTransferPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; amount?: string }> }) {
  await requireUser();
  const { from, to, amount } = await searchParams;
  const paise = typeof amount === "string" ? parseRupees(amount) : null;
  const db = await getDb();
  const day = today();
  const [accounts, categories] = await Promise.all([listAccounts(db, day), listCategories(db)]);
  const known = (id?: string) => (accounts.some((account) => account.id === id) ? id! : "");
  // Prefill the other side with the first bank account, which is where payments usually come from.
  const bank = accounts.find((account) => account.kind === "bank" && account.id !== to)?.id ?? "";

  return (
    <>
      <PageCover title="Transfer" />
      <PageBody>
        <TransferForm
          action={saveTransfer.bind(null, null)}
          accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
          categories={categories}
          initial={{ fromAccountId: known(from) || (to ? bank : ""), toAccountId: known(to), amount: paise && paise > 0 ? toRupeeInput(paise) : "", date: day }}
        />
      </PageBody>
    </>
  );
}
