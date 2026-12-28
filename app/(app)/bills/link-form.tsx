"use client";

import { useActionState } from "react";
import { Button, Notice } from "@/components/ui";
import type { FormState } from "@/lib/form";

export function LinkForm({ action, name }: { action: () => Promise<FormState>; name: string }) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit} className="grid justify-items-start gap-2 pt-2">
      {state.message && <Notice>{state.message}</Notice>}
      <Button type="submit" look="plain" disabled={pending} aria-label={`Yes, this was ${name}`}>{pending ? "Saving…" : "Yes, same payment"}</Button>
    </form>
  );
}
