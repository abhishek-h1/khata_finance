"use client";

import { useActionState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Amount, Button, Notice } from "@/components/ui";
import { ConvertForm } from "../[id]/convert-form";
import type { MainCategory } from "@/lib/data/categories";
import type { Group } from "@/lib/data/sort";
import type { FormState } from "@/lib/form";

type Save = (previous: FormState, data: FormData) => Promise<FormState>;
type Props = {
  group: Group;
  categories: MainCategory[];
  save: Save;
  accounts: { id: string; name: string; kind: string }[];
  /** Money out only: these may be investments or moves between accounts. */
  move?: Save;
};

export function SortRow({ group, categories, save, accounts, move }: Props) {
  const [state, submit, saving] = useActionState(save, {});
  return (
    <li className="py-4">
      <form action={submit} className="grid grid-cols-1 gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 truncate font-extrabold">{group.name}</h2>
          <Amount value={group.total} plus colour={group.total > 0} />
        </div>
        <p className="-mt-2 text-[0.9375rem] text-ink-soft">
          {group.count} {group.count === 1 ? "entry" : "entries"}
        </p>
        {state.message && <Notice>{state.message}</Notice>}
        <CategorySelect label="Category" name="categoryId" id={`category-${group.kind}-${group.key}`} kind={group.kind} categories={categories} error={state.errors?.categoryId} />
        <div className="flex items-center justify-between gap-3">
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="remember" value="1" defaultChecked className="size-5" />
            Remember for next time
          </label>
          <Button type="submit" disabled={saving}>Save</Button>
        </div>
      </form>
      {move && (
        <details className="mt-1">
          <summary className="disclosure min-h-11 px-0! py-2 text-link">These were investments or transfers</summary>
          <ConvertForm accounts={accounts} categories={categories} save={move} idSuffix={`-${group.key}`} label={group.count === 1 ? "Move it" : `Move all ${group.count}`} />
        </details>
      )}
    </li>
  );
}
