"use client";

import { useActionState, useState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  accounts: { id: string; name: string; kind: string }[];
  categories: MainCategory[];
  initial: Record<string, string>;
};

export function TransferForm({ action, accounts, categories, initial }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const values = state.values ?? initial;
  const [toId, setToId] = useState(initial.toAccountId ?? "");
  const errors = state.errors ?? {};
  const investing = accounts.find((account) => account.id === toId)?.kind === "investment";
  const options = accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>);

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Amount (₹)" name="amount" inputMode="decimal" autoComplete="off" defaultValue={values.amount} error={errors.amount} />
      <SelectField label="From" name="fromAccountId" defaultValue={values.fromAccountId ?? ""} error={errors.fromAccountId}>
        <option value="">Pick an account</option>
        {options}
      </SelectField>
      <SelectField label="To" name="toAccountId" value={toId} onChange={(event) => setToId(event.target.value)} error={errors.toAccountId}>
        <option value="">Pick an account</option>
        {options}
      </SelectField>
      {investing && <CategorySelect label="Category" name="categoryId" kind="investment" categories={categories} defaultValue={values.categoryId ?? ""} />}
      <TextField label="Date" name="date" type="date" defaultValue={values.date} error={errors.date} />
      <TextField label="Note (optional)" name="note" autoComplete="off" defaultValue={values.note} error={errors.note} />
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save transfer"}</Button>
        <ButtonLink look="plain" href="/spending">Cancel</ButtonLink>
      </div>
    </form>
  );
}
