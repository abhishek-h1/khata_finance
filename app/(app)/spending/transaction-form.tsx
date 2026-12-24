"use client";

import { startTransition, useActionState, useState } from "react";
import { CategorySelect } from "@/components/category-select";
import { Button, ButtonLink, Notice, SelectField, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { RecentMerchant } from "@/lib/data/transactions";
import { shortName, suggestPattern } from "@/lib/domain/merchant";
import { formatPaise, parseRupees } from "@/lib/domain/money";
import type { FormState } from "@/lib/form";

type Props = {
  action: (previous: FormState, data: FormData) => Promise<FormState>;
  accounts: { id: string; name: string }[];
  categories: MainCategory[];
  merchants: RecentMerchant[];
  initial: {
    accountId: string;
    date: string;
    kind?: "expense" | "income";
    amount?: string;
    merchant?: string;
    categoryId?: string;
    note?: string;
    refund?: boolean;
    oneTime?: boolean;
    /** Two or more parts when the transaction is already split. */
    splits?: Part[];
  };
  /** Only an existing transaction can be split. */
  canSplit?: boolean;
};

type Part = { categoryId: string; amount: string };

export function TransactionForm({ action, accounts, categories, merchants, initial, canSplit }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  const [kind, setKind] = useState(initial.kind ?? "expense");
  const [amount, setAmount] = useState(initial.amount ?? "");
  const [merchant, setMerchant] = useState(initial.merchant ?? "");
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? "");
  const [accountId, setAccountId] = useState(initial.accountId);
  const [parts, setParts] = useState<Part[] | null>(initial.splits ?? null);
  const errors = state.errors ?? {};
  const [refund, setRefund] = useState(initial.refund ?? false);

  const fits = (id: string, wanted: string) => categories.some((main) => main.kind === wanted && main.children.some((child) => child.id === id));

  // Offered on an existing entry once its category changes. A refund is left to the person.
  const pattern =
    canSplit && !parts && categoryId && categoryId !== (initial.categoryId ?? "") && !(kind === "expense" && refund) ? suggestPattern(merchant) : "";

  function changeKind(next: "expense" | "income") {
    setKind(next);
    if (!fits(categoryId, next)) setCategoryId("");
    setParts((all) => all && all.map((part) => (fits(part.categoryId, next) ? part : { ...part, categoryId: "" })));
  }

  const changePart = (index: number, change: Partial<Part>) =>
    setParts((all) => all!.map((part, at) => (at === index ? { ...part, ...change } : part)));
  const left = parts ? (parseRupees(amount) ?? 0) - parts.reduce((total, part) => total + (parseRupees(part.amount) ?? 0), 0) : 0;

  function fill(recent: RecentMerchant) {
    setKind(recent.kind);
    setMerchant(recent.merchant);
    setCategoryId(recent.categoryId && fits(recent.categoryId, recent.kind) ? recent.categoryId : "");
    if (accounts.some((account) => account.id === recent.accountId)) setAccountId(recent.accountId);
  }

  return (
    <form
      action={submit}
      // Sending it ourselves stops React clearing the fields when there is an error.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => submit(data));
      }}
      className="grid gap-5"
    >
      {state.message && <Notice>{state.message}</Notice>}
      <fieldset className="grid grid-cols-2 gap-1 rounded-2xl bg-shade p-1">
        <legend className="sr-only">Type</legend>
        {(["expense", "income"] as const).map((value) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl font-semibold text-ink-soft has-checked:bg-surface has-checked:font-extrabold has-checked:text-link has-focus-visible:outline-2 has-focus-visible:outline-link">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => changeKind(value)} className="sr-only" />
            {value === "expense" ? "Spending" : "Income"}
          </label>
        ))}
      </fieldset>
      <TextField label="Amount (₹)" name="amount" value={amount} onChange={(event) => setAmount(event.target.value)} error={errors.amount} inputMode="decimal" autoComplete="off" autoFocus={!canSplit} className="figure !min-h-16 !text-3xl" />
      {merchants.length > 0 && (
        <div role="group" aria-label="Recent" className="flex flex-wrap gap-2">
          {merchants.map((recent) => (
            <Button key={recent.merchant} look="plain" onClick={() => fill(recent)}>{shortName(recent.merchant)}</Button>
          ))}
        </div>
      )}
      <TextField label={kind === "expense" ? "Where (optional)" : "From (optional)"} name="merchant" value={merchant} onChange={(event) => setMerchant(event.target.value)} error={errors.merchant} autoComplete="off" />
      {parts ? (
        <fieldset className="grid gap-4 border-y border-rule py-4">
          <legend className="font-semibold">Split</legend>
          <input type="hidden" name="split" value="on" />
          <input type="hidden" name="categoryId" value="" />
          {parts.map((part, index) => (
            <div key={index} className="grid grid-cols-[1fr_7rem] gap-3">
              <CategorySelect label={`Category ${index + 1}`} name={`splitCategory${index}`} kind={kind} categories={categories} value={part.categoryId} onChange={(event) => changePart(index, { categoryId: event.target.value })} />
              <TextField label={`Amount ${index + 1}`} name={`splitAmount${index}`} inputMode="decimal" autoComplete="off" value={part.amount} onChange={(event) => changePart(index, { amount: event.target.value })} />
            </div>
          ))}
          <p role="status" className="font-medium">
            {left === 0 ? "All assigned" : left > 0 ? `${formatPaise(left)} left to assign` : `${formatPaise(-left)} too much`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button look="plain" onClick={() => setParts([...parts, { categoryId: "", amount: "" }])}>Add part</Button>
            <Button look="plain" onClick={() => (parts.length > 2 ? setParts(parts.slice(0, -1)) : setParts(null))}>
              {parts.length > 2 ? "Remove last part" : "Stop splitting"}
            </Button>
          </div>
        </fieldset>
      ) : (
        <>
          <CategorySelect label="Category" name="categoryId" kind={kind} categories={categories} value={categoryId} onChange={(event) => setCategoryId(event.target.value)} error={errors.categoryId} />
          {pattern && (
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="remember" className="size-5" />
              Always use this for {pattern}
            </label>
          )}
          {canSplit && (
            <Button look="plain" className="justify-self-start" onClick={() => setParts([{ categoryId, amount: "" }, { categoryId: "", amount: "" }])}>Split</Button>
          )}
        </>
      )}
      <SelectField label="Account" name="accountId" value={accountId} onChange={(event) => setAccountId(event.target.value)} error={errors.accountId}>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </SelectField>
      <TextField label="Date" name="date" type="date" defaultValue={initial.date} error={errors.date} />
      <details open={errors.note || initial.note || initial.refund || initial.oneTime ? true : undefined}>
        <summary className="disclosure min-h-11 py-2 text-link">More</summary>
        <div className="grid gap-4 pt-2">
          <TextField label="Note (optional)" name="note" defaultValue={initial.note} error={errors.note} autoComplete="off" />
          {kind === "expense" && (
            <>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="refund" checked={refund} onChange={(event) => setRefund(event.target.checked)} className="size-5" />
                <span><span className="block font-medium">Refund</span><span className="block text-[0.9375rem] text-ink-soft">Money that came back for something you bought</span></span>
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="oneTime" defaultChecked={initial.oneTime} className="size-5" />
                <span><span className="block font-medium">One-time purchase</span><span className="block text-[0.9375rem] text-ink-soft">Left out of your usual spending in the forecast</span></span>
              </label>
            </>
          )}
        </div>
      </details>
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        <ButtonLink look="plain" href="/spending">Cancel</ButtonLink>
      </div>
    </form>
  );
}
