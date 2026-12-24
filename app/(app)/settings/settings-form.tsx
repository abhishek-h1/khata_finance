"use client";

import { useActionState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import type { FormState } from "@/lib/form";

type Props = { action: (previous: FormState, data: FormData) => Promise<FormState>; monthStartDay: string; safetyAmount: string };

export function SettingsForm({ action, ...initial }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    // The key refills the fields after saving, because React clears a form when its action finishes.
    <form action={submit} className="grid justify-items-start gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <div className="grid w-full gap-5">
        <TextField label="Month starts on day" name="monthStartDay" inputMode="numeric" autoComplete="off" defaultValue={state.values?.monthStartDay ?? initial.monthStartDay} error={state.errors?.monthStartDay} hint="Your salary day, or 1 for calendar months" />
        <TextField label="Safety amount (₹)" name="safetyAmount" inputMode="decimal" autoComplete="off" defaultValue={state.values?.safetyAmount ?? initial.safetyAmount} error={state.errors?.safetyAmount} hint="The forecast warns you below this" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
    </form>
  );
}
