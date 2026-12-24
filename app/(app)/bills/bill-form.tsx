"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import { formatPaise, parseRupees, type Paise } from "@/lib/domain/money";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  id: string;
  /** What the recorded transactions say the bill should be. */
  expected: Paise;
  initial: { totalDue: string; minimumDue: string; dueDate: string };
  transactionsHref: string;
};

export function BillForm({ action, id, expected, initial, transactionsHref }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const values = state.values ?? initial;
  const [total, setTotal] = useState(initial.totalDue);
  const typed = parseRupees(total);
  const gap = typed === null ? 0 : typed - expected;
  const errors = state.errors ?? {};

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid justify-items-start gap-3 py-2" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Total due (₹)" name="totalDue" id={`total-${id}`} inputMode="decimal" autoComplete="off" value={total} onChange={(event) => setTotal(event.target.value)} error={errors.totalDue} />
      {gap !== 0 && (
        <p role="status">
          {formatPaise(Math.abs(gap))} {gap > 0 ? "more" : "less"} than the {formatPaise(expected)} recorded here.{" "}
          <Link href={transactionsHref} className="inline-flex min-h-11 items-center text-link underline">Check this period</Link>
        </p>
      )}
      <TextField label="Minimum due (optional)" name="minimumDue" id={`minimum-${id}`} inputMode="decimal" autoComplete="off" defaultValue={values.minimumDue} error={errors.minimumDue} />
      <TextField label="Pay by" name="dueDate" id={`due-${id}`} type="date" defaultValue={values.dueDate} error={errors.dueDate} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save bill"}</Button>
    </form>
  );
}
