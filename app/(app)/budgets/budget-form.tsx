"use client";

import { useActionState } from "react";
import { Button, ButtonLink, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

type Props = { action: (previous: FormState, data: FormData) => Promise<FormState>; amount: string; hint?: string };

export function BudgetForm({ action, amount, hint }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Monthly limit (₹)" name="amount" inputMode="decimal" autoComplete="off" defaultValue={state.values?.amount ?? amount} error={state.errors?.amount} hint={hint} />
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save budget"}</Button>
        <ButtonLink look="plain" href="/budgets">Cancel</ButtonLink>
      </div>
    </form>
  );
}
