"use client";

import { useActionState, useState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import { formatMonth, type Month } from "@/lib/domain/dates";
import { DIRECTIONS, type Direction } from "@/lib/domain/scenario";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  categories: MainCategory[];
  starts: Month[];
  ends: Month[];
  cancel: string;
  initial: { name: string; direction: Direction; amount: string; categoryId: string; kind: "one_time" | "recurring"; startMonth: Month; endMonth: string; growth: string };
};

export function ChangeForm({ action, categories, starts, ends, cancel, initial }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const [direction, setDirection] = useState<Direction>(initial.direction);
  const [kind, setKind] = useState(initial.kind);
  const value = (name: keyof Props["initial"]) => state.values?.[name] ?? initial[name];
  const errors = state.errors ?? {};

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid gap-5" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Name" name="name" autoComplete="off" defaultValue={value("name")} error={errors.name} />
      <SelectField label="What changes" name="direction" value={direction} onChange={(event) => setDirection(event.target.value as Direction)}>
        {Object.entries(DIRECTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </SelectField>
      <TextField
        label="Amount (₹)"
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={value("amount")}
        error={errors.amount}
        hint="Only the difference. Rent going from ₹25,000 to ₹30,000 is ₹5,000 more"
      />
      <CategorySelect label="Category (optional)" name="categoryId" kind={direction.startsWith("earn") ? "income" : "expense"} categories={categories} defaultValue={value("categoryId")} />
      <SelectField label="How often" name="kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
        <option value="one_time">Once</option>
        <option value="recurring">Every month</option>
      </SelectField>
      <SelectField label={kind === "one_time" ? "Month" : "Starts in"} name="startMonth" defaultValue={value("startMonth")} error={errors.startMonth}>
        {starts.map((month) => <option key={month} value={month}>{formatMonth(month)}</option>)}
      </SelectField>
      {kind === "recurring" && (
        <>
          <SelectField label="Ends after (optional)" name="endMonth" defaultValue={value("endMonth")} error={errors.endMonth}>
            <option value="">No end</option>
            {ends.map((month) => <option key={month} value={month}>{formatMonth(month)}</option>)}
          </SelectField>
          <TextField label="Yearly increase in percent (optional)" name="growth" inputMode="decimal" autoComplete="off" defaultValue={value("growth")} error={errors.growth} />
        </>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save change"}</Button>
        <ButtonLink look="plain" href={cancel}>Cancel</ButtonLink>
      </div>
    </form>
  );
}
