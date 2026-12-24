"use client";

import { useActionState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, Notice, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { CategoryRule } from "@/lib/data/rules";
import type { FormState } from "@/lib/form";

type Props = {
  rule: CategoryRule;
  categories: MainCategory[];
  save: (previous: FormState, data: FormData) => Promise<FormState>;
  apply: () => Promise<FormState>;
  remove: () => Promise<void>;
};

export function RuleRow({ rule, categories, save, apply, remove }: Props) {
  const [saved, submit, saving] = useActionState(save, {});
  const [applied, run, applying] = useActionState(apply, {});
  return (
    <li>
      <details>
        <summary className="flex min-h-14 items-center justify-between gap-4 py-2">
          <span className="min-w-0 truncate">{rule.pattern}</span>
          <span className="shrink-0 text-ink-soft">{rule.categoryName}</span>
        </summary>
        <div className="grid gap-4 pb-4">
          <form action={submit} className="grid justify-items-start gap-3" key={JSON.stringify(saved)}>
            {saved.message && <Notice>{saved.message}</Notice>}
            <TextField label="Text to look for" name="pattern" id={`pattern-${rule.id}`} defaultValue={saved.values?.pattern ?? rule.pattern} autoComplete="off" />
            <CategorySelect label="Category" name="categoryId" kind={rule.kind} categories={categories} defaultValue={saved.values?.categoryId ?? rule.categoryId} />
            <Button type="submit" disabled={saving}>Save rule</Button>
          </form>
          {applied.message && <Notice>{applied.message}</Notice>}
          <form action={run} className="grid justify-items-start gap-1">
            <Button type="submit" look="plain" disabled={applying}>Apply to past entries</Button>
            <p className="text-[0.9375rem] text-ink-soft">Fills only entries that have no category.</p>
          </form>
          <form action={remove}>
            <Button type="submit" look="danger">Delete rule</Button>
          </form>
        </div>
      </details>
    </li>
  );
}
