"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

export function NameForm({ action, name, label }: { action: (previous: FormState, data: FormData) => Promise<FormState>; name: string; label: string }) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit} className="grid justify-items-start gap-3" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <div className="w-full">
        <TextField label="Name" name="name" autoComplete="off" defaultValue={state.values?.name ?? name} error={state.errors?.name} hint="Such as Goa trip or Rent rise" />
      </div>
      <Button type="submit" disabled={pending}>{label}</Button>
    </form>
  );
}
