"use client";

import { useActionState } from "react";
import { Button, Notice } from "@/components/ui";
import type { FormState } from "@/lib/form";

type State = FormState & { edited?: boolean };

export function UndoForm({ action }: { action: (previous: State, data: FormData) => Promise<State> }) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <details>
      <summary className="disclosure min-h-11 py-2 text-debit">Undo this import</summary>
      <form action={submit} className="grid justify-items-start gap-2 pb-2">
        {state.message ? <Notice>{state.message}</Notice> : <p className="text-ink-soft">Removes the rows it added and puts your entries back as they were.</p>}
        {state.edited && <input type="hidden" name="force" value="yes" />}
        <Button type="submit" look="danger" disabled={pending}>{state.edited ? "Undo anyway" : "Yes, undo it"}</Button>
      </form>
    </details>
  );
}
