"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Notice, TextField } from "@/components/ui";
import { formatPaise, parseRupees, toRupeeInput, type Paise } from "@/lib/domain/money";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  id: string;
  /** What the recorded transactions say the bill should be, for each bill date near the usual one. */
  expected: Record<string, Paise>;
  /** A `totalDue` of null follows what is recorded up to the bill date. */
  initial: { billDate: string; totalDue: string | null; minimumDue: string; dueDate: string };
  transactionsHref: string;
};

export function BillForm({ action, id, expected, initial, transactionsHref }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const values = state.values ?? initial;
  const [billDate, setBillDate] = useState(initial.billDate);
  const [ownTotal, setTotal] = useState(initial.totalDue);
  const recorded: Paise | undefined = expected[billDate];
  const total = ownTotal ?? (recorded === undefined ? "" : toRupeeInput(recorded));
  const typed = parseRupees(total);
  const gap = typed === null || recorded === undefined ? 0 : typed - recorded;
  const errors = state.errors ?? {};

  return (
    // The key refills the fields after an error, because React clears a form when its action finishes.
    <form action={submit} className="grid justify-items-start gap-3 py-2" key={JSON.stringify(state)}>
      {state.message && <Notice>{state.message}</Notice>}
      <TextField label="Bill date" name="billDate" id={`billed-${id}`} type="date" value={billDate} onChange={(event) => setBillDate(event.target.value)} error={errors.billDate} />
      <TextField label="Total due (₹)" name="totalDue" id={`total-${id}`} inputMode="decimal" autoComplete="off" value={total} onChange={(event) => setTotal(event.target.value)} error={errors.totalDue} />
      {gap !== 0 && (
        <p role="status">
          {formatPaise(Math.abs(gap))} {gap > 0 ? "more" : "less"} than the {formatPaise(recorded ?? 0)} recorded here.{" "}
          <Link href={transactionsHref} className="inline-flex min-h-11 items-center text-link underline">Check this period</Link>
        </p>
      )}
      <TextField label="Minimum due (optional)" name="minimumDue" id={`minimum-${id}`} inputMode="decimal" autoComplete="off" defaultValue={values.minimumDue} error={errors.minimumDue} />
      <TextField label="Pay by" name="dueDate" id={`due-${id}`} type="date" defaultValue={values.dueDate} error={errors.dueDate} />
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save bill"}</Button>
    </form>
  );
}
