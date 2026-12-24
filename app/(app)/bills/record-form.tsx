"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

type Props = { action: (previous: FormState, data: FormData) => Promise<FormState>; id: string; amount: string; date: string };

export function RecordForm({ action, id, amount, date }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <details>
      <summary className="disclosure min-h-11 py-2 text-link">Record it</summary>
      <form action={submit} className="grid justify-items-start gap-3 pt-2 pb-2" key={JSON.stringify(state)}>
        {state.message && <Notice>{state.message}</Notice>}
        {/* The ids must differ between rows, so each label points at its own field. */}
        <TextField label="Amount (₹)" name="amount" id={`amount-${id}`} inputMode="decimal" autoComplete="off" defaultValue={state.values?.amount ?? amount} error={state.errors?.amount} />
        <TextField label="Date" name="date" id={`date-${id}`} type="date" defaultValue={state.values?.date ?? date} error={state.errors?.date} />
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </form>
    </details>
  );
}
