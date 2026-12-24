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
};

export function ConvertForm({ accounts, categories, save, idSuffix = "", label = "Make it a transfer" }: Props) {
  const [state, submit, saving] = useActionState(save, {});
  // An investment account is the usual answer, so start there.
  const first = accounts.find((account) => account.kind === "investment")?.id ?? "";
  return (
    <form action={submit} className="grid grid-cols-1 gap-4 pt-2" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <SelectField label="Money went to" name="toAccountId" id={`toAccountId${idSuffix}`} defaultValue={state.values?.toAccountId ?? first} error={state.errors?.toAccountId}
        hint="For a SIP, pick an investment account. Don't use this if that account already shows the money arriving.">
        <option value="">Pick an account</option>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </SelectField>
      <CategorySelect label="Investment type (investments only)" name="categoryId" id={`investment${idSuffix}`} kind="investment" categories={categories} defaultValue={state.values?.categoryId ?? ""} />
      <Button type="submit" disabled={saving} className="justify-self-start">{label}</Button>
    </form>
  );
}
