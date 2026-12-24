"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

type Save = (previous: FormState, data: FormData) => Promise<FormState>;

export function GoalForm({ save }: { save: Save }) {
  const [state, submit, saving] = useActionState(save, {});
  return (
    <form action={submit} className="grid gap-4" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="What it is for" name="name" defaultValue={state.values?.name} error={state.errors?.name} autoComplete="off" />
      <TextField label="Amount needed (₹)" name="target" inputMode="decimal" defaultValue={state.values?.target} error={state.errors?.target} autoComplete="off" />
      <TextField label="Needed by (optional)" name="targetMonth" type="month" defaultValue={state.values?.targetMonth} error={state.errors?.targetMonth} />
      <Button type="submit" disabled={saving} className="justify-self-start">Add goal</Button>
    </form>
  );
}

export function EntryForm({ id, save }: { id: string; save: Save }) {
  const [state, submit, saving] = useActionState(save, {});
  return (
    <form action={submit} className="grid gap-3" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Amount (₹)" name="amount" id={`amount-${id}`} inputMode="decimal" defaultValue={state.values?.amount} error={state.errors?.amount} autoComplete="off" />
      <div className="flex gap-3">
        <Button type="submit" name="direction" value="add" disabled={saving}>Set aside</Button>
        <Button type="submit" name="direction" value="take" look="plain" disabled={saving}>Take out</Button>
      </div>
    </form>
  );
}
