"use client";

import { useActionState, useState } from "react";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import { ACCOUNT_KINDS } from "@/lib/domain/account-form";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  initial: Record<string, string>;
};

export function AccountForm({ action, initial }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const values = state.values ?? initial;
  const [kind, setKind] = useState(initial.kind);
  const owed = kind === "card" || kind === "loan";
  const errors = state.errors ?? {};

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <SelectField label="Type" name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
        {Object.entries(ACCOUNT_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      <TextField label="Name" name="name" defaultValue={values.name} error={errors.name} hint="What you call it, such as Salary account" autoComplete="off" />
      <TextField label="Bank or company (optional)" name="institution" defaultValue={values.institution} error={errors.institution} autoComplete="off" />
      <TextField label="Last 4 digits (optional)" name="last4" defaultValue={values.last4} error={errors.last4} inputMode="numeric" maxLength={4} hint="Never enter the full number" autoComplete="off" />
      <TextField label={owed ? "Amount owed at the start" : "Balance at the start"} name="openingBalance" defaultValue={values.openingBalance} error={errors.openingBalance} inputMode="decimal" autoComplete="off" />
      <TextField label="Start date" name="openingDate" type="date" defaultValue={values.openingDate} error={errors.openingDate} hint="Transactions from this date onwards change the balance" />
      {kind === "card" && (
        <>
          <TextField label="Bill is made on day" name="billingDay" defaultValue={values.billingDay} error={errors.billingDay} inputMode="numeric" hint="Day of the month, from your card statement" />
          <TextField label="Payment is due on day" name="dueDay" defaultValue={values.dueDay} error={errors.dueDay} inputMode="numeric" />
          <TextField label="Credit limit (optional)" name="creditLimit" defaultValue={values.creditLimit} error={errors.creditLimit} inputMode="decimal" />
        </>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save account"}</Button>
        <ButtonLink look="plain" href="/accounts">Cancel</ButtonLink>
      </div>
    </form>
  );
}
