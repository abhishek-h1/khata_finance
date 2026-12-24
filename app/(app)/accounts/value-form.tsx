"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

type Props = { action: (previous: FormState, data: FormData) => Promise<FormState>; owed: boolean; today: string };

export function ValueForm({ action, owed, today }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid justify-items-start gap-4" key={JSON.stringify(state)}>
      <h2 className="font-semibold">Update value</h2>
      {state.message && <Notice>{state.message}</Notice>}
      <div className="grid w-full gap-4">
        <TextField
          label={owed ? "Amount you owe (₹)" : "Value now (₹)"}
          name="value"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={state.values?.value}
          error={state.errors?.value}
          hint="Include any money moved in up to this date"
        />
        <TextField label="As on" name="date" type="date" max={today} defaultValue={state.values?.date ?? today} error={state.errors?.date} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save value"}</Button>
    </form>
  );
}
