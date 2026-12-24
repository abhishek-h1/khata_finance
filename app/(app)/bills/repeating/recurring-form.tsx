"use client";

import { startTransition, useActionState, useState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import { FREQUENCIES } from "@/lib/domain/recurring";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  accounts: { id: string; name: string; kind: string }[];
  categories: MainCategory[];
  initial: Record<string, string>;
};

const TYPES = { expense: "Spending", income: "Income", transfer: "Transfer" } as const;

export function RecurringForm({ action, accounts, categories, initial }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const [kind, setKind] = useState(initial.kind as keyof typeof TYPES);
  const [accountId, setAccountId] = useState(initial.accountId ?? "");
  const [toAccountId, setToAccountId] = useState(initial.toAccountId ?? "");
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? "");
  const errors = state.errors ?? {};

  const investing = accounts.find((account) => account.id === toAccountId)?.kind === "investment";
  const categoryKind = kind === "transfer" ? (investing ? "investment" : null) : kind;
  const own = accounts.filter((account) => kind === "transfer" || !["investment", "loan"].includes(account.kind));
  const options = (list: Props["accounts"]) => list.map((account) => <option key={account.id} value={account.id}>{account.name}</option>);

  return (
    <form
      action={submit}
      // Sending it ourselves stops React clearing the fields when there is an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => submit(data));
      }}
      className="grid gap-5"
    >
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Name" name="name" defaultValue={initial.name} error={errors.name} hint="Such as Rent or Salary" autoComplete="off" />
      <SelectField label="Type" name="kind" value={kind} onChange={(event) => { setKind(event.target.value as keyof typeof TYPES); setCategoryId(""); }}>
        {Object.entries(TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <TextField label="Amount (₹)" name="amount" inputMode="decimal" autoComplete="off" defaultValue={initial.amount} error={errors.amount} />
      <SelectField label={kind === "transfer" ? "From" : "Account"} name="accountId" value={accountId} onChange={(event) => setAccountId(event.target.value)} error={errors.accountId}>
        <option value="">Pick an account</option>
        {options(own)}
      </SelectField>
      {kind === "transfer" && (
        <SelectField label="To" name="toAccountId" value={toAccountId} onChange={(event) => setToAccountId(event.target.value)} error={errors.toAccountId}>
          <option value="">Pick an account</option>
          {options(accounts)}
        </SelectField>
      )}
      {categoryKind && (
        <CategorySelect label="Category" name="categoryId" kind={categoryKind} categories={categories} value={categoryId} onChange={(event) => setCategoryId(event.target.value)} />
      )}
      <SelectField label="How often" name="frequency" defaultValue={initial.frequency}>
        {Object.entries(FREQUENCIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <TextField label="First due date" name="startDate" type="date" defaultValue={initial.startDate} error={errors.startDate} hint="Its day of the month repeats" />
      <TextField label="End date (optional)" name="endDate" type="date" defaultValue={initial.endDate} error={errors.endDate} />
      <TextField label="Remind me this many days before" name="remindDaysBefore" inputMode="numeric" defaultValue={initial.remindDaysBefore} error={errors.remindDaysBefore} />
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <ButtonLink look="plain" href="/bills/repeating">Cancel</ButtonLink>
      </div>
    </form>
  );
}
