"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

export function BalanceForm({ action, owed }: { action: (previous: FormState, data: FormData) => Promise<FormState>; owed: boolean }) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <details>
      <summary className="disclosure min-h-11 py-2 text-link">{owed ? "Statement shows a different amount?" : "Bank shows a different balance?"}</summary>
      <form action={submit} className="grid justify-items-start gap-3 pt-2" key={JSON.stringify(state)}>
        {state.message && <Notice>{state.message}</Notice>}
        <TextField label={owed ? "Amount you owe today" : "Balance today"} name="balance" inputMode="decimal" autoComplete="off" defaultValue={state.values?.balance} error={state.errors?.balance} />
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Fix balance"}</Button>
      </form>
    </details>
  );
}
