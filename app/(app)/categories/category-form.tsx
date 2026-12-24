"use client";

import { useActionState, useState } from "react";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import { CATEGORY_KINDS } from "@/lib/domain/category-form";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  initial: Record<string, string>;
  /** Main categories this one may sit under. Left out when editing a main category, which cannot move. */
  parents?: { id: string; name: string }[];
  isNew?: boolean;
};

export function CategoryForm({ action, initial, parents, isNew }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const values = state.values ?? initial;
  const [parentId, setParentId] = useState(initial.parentId ?? "");
  const errors = state.errors ?? {};

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Name" name="name" defaultValue={values.name} error={errors.name} autoComplete="off" />
      {parents && (
        <SelectField label="Under" name="parentId" value={parentId} onChange={(event) => setParentId(event.target.value)} error={errors.parentId}>
          {isNew && <option value="">Nothing, make it a main category</option>}
          {parents.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
        </SelectField>
      )}
      {isNew && !parentId && (
        <SelectField label="Type" name="kind" defaultValue={values.kind} error={errors.kind}>
          {Object.entries(CATEGORY_KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save category"}</Button>
        <ButtonLink look="plain" href="/categories">Cancel</ButtonLink>
      </div>
    </form>
  );
}
