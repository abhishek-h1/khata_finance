"use client";

import { useActionState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, Notice, SelectField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { FormState } from "@/lib/form";

type Props = {
  accounts: { id: string; name: string; kind: string }[];
  categories: MainCategory[];
  save: (previous: FormState, data: FormData) => Promise<FormState>;
  /** Keeps field ids apart when the form is on a page more than once. */
  idSuffix?: string;
  label?: string;
  /** The money came in, as when a card bill is paid. */
  received?: boolean;
};

export function ConvertForm({ accounts, categories, save, idSuffix = "", label = "Make it a transfer", received = false }: Props) {
  const [state, submit, saving] = useActionState(save, {});
  // An investment account is the usual answer, or a bank for money that came in. Start there.
  const first = accounts.find((account) => account.kind === (received ? "bank" : "investment"))?.id ?? "";
  return (
    <form action={submit} className="grid grid-cols-1 gap-4 pt-2" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <SelectField label={received ? "Paid from" : "Money went to"} name="toAccountId" id={`toAccountId${idSuffix}`} defaultValue={state.values?.toAccountId ?? first} error={state.errors?.toAccountId}
        hint={received ? "If that account already has the payment within 3 days, the two are joined." : "For a SIP, pick an investment account. If that account already shows the money arriving within 3 days, the two are joined."}>
        <option value="">Pick an account</option>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </SelectField>
      {!received && <CategorySelect label="Investment type (investments only)" name="categoryId" id={`investment${idSuffix}`} kind="investment" categories={categories} defaultValue={state.values?.categoryId ?? ""} />}
      <Button type="submit" disabled={saving} className="justify-self-start">{label}</Button>
    </form>
  );
}
