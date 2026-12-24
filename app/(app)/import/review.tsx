"use client";

import { useState, useTransition } from "react";
import { CategorySelect } from "@/components/category-select";
import { Amount, Button, ButtonLink, Notice, SelectField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { ImportCounts, PreviewRow } from "@/lib/data/imports";
import type { CategoryRule } from "@/lib/data/rules";
import { formatDay } from "@/lib/domain/dates";
import type { Decision } from "@/lib/domain/import-form";
import { rulesFor, suggestPattern } from "@/lib/domain/merchant";
import { categoryFor } from "@/lib/domain/statement";
import type { Statement } from "@/lib/import/layout";
import { rememberRule } from "../categories/rules/actions";
import { saveRows } from "./actions";

type Props = {
  accountId: string;
  fileName: string;
  statement: Statement;
  preview: PreviewRow[];
  gap: number | null;
  categories: MainCategory[];
  rules: CategoryRule[];
};

/** Transfers to confirm first, then new rows, matches, and rows already imported. */
const rank = (row: PreviewRow) => (row.transfer ? 0 : row.status === "new" ? 1 : row.status === "match" ? 2 : 3);

export function Review({ accountId, fileName, statement, preview, gap, categories, rules }: Props) {
  /** Rows whose category the person picked, which may become a rule. */
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [remembered, setRemembered] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>(() => preview.map((_, index) => {
    const row = statement.rows[index];
    return { action: "auto", categoryId: categoryFor(row.description, rulesFor(row.amount, rules)), transferWith: null };
  }));
  const [saveAnyway, setSaveAnyway] = useState(false);
  const [result, setResult] = useState<{ counts?: ImportCounts; message?: string }>({});
  const [saving, startSaving] = useTransition();
  const change = (index: number, next: Partial<Decision>) => setDecisions((all) => all.map((one, at) => (at === index ? { ...one, ...next } : one)));
  const count = (status: PreviewRow["status"]) => preview.filter((row) => row.status === status).length;
  const order = preview.map((_, index) => index).filter((index) => preview[index].status !== "duplicate").sort((a, b) => rank(preview[a]) - rank(preview[b]));
  const off = gap !== null && gap !== 0;

  if (result.counts) {
    const { added, matched, duplicate, skipped } = result.counts;
    return (
      <div className="grid justify-items-start gap-3" role="status">
        <p className="font-semibold">Saved. {added} added, {matched} updated, {duplicate} already there, {skipped} skipped.</p>
        <ButtonLink href="/spending">See spending</ButtonLink>
        <ButtonLink look="plain" href="/import/history">Import history</ButtonLink>
      </div>
    );
  }

  const kindOf = (categoryId: string) => categories.find((main) => main.children.some((child) => child.id === categoryId))?.kind;

  /** The rule worth offering for a row, or nothing when its category does not fit the direction of the money. */
  function offer(index: number): string {
    const { categoryId } = decisions[index];
    const row = statement.rows[index];
    if (!picked[index] || !categoryId || kindOf(categoryId) !== (row.amount < 0 ? "expense" : "income")) return "";
    return suggestPattern(row.description);
  }

  function choose(index: number, categoryId: string | null) {
    change(index, { categoryId });
    setPicked((all) => ({ ...all, [index]: true }));
  }

  async function always(pattern: string, index: number) {
    const categoryId = decisions[index].categoryId!;
    const failed = await rememberRule(pattern, categoryId);
    if (failed.message) return setResult(failed);
    setRemembered((all) => [...all, pattern]);
    const moneyOut = statement.rows[index].amount < 0;
    setDecisions((all) =>
      all.map((one, at) => {
        const row = statement.rows[at];
        const fits = !one.categoryId && row.amount < 0 === moneyOut && row.description.toLowerCase().includes(pattern);
        return fits ? { ...one, categoryId } : one;
      }),
    );
  }

  function save() {
    startSaving(async () => {
      try {
        setResult(await saveRows({ accountId, fileName: fileName.slice(0, 200), rows: statement.rows, opening: statement.opening, closing: statement.closing, decisions, saveAnyway }));
      } catch {
        setResult({ message: "Not saved. Check your connection and try again." });
      }
    });
  }

  return (
    <div className="grid gap-4">
      <p role="status">{count("new")} new, {count("match")} already entered by you, {count("duplicate")} imported before.</p>
      {off && (
        <div className="grid gap-2 rounded bg-notice px-4 py-3">
          <p>The rows are out by <Amount value={Math.abs(gap)} /> from the closing balance.</p>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5" checked={saveAnyway} onChange={(event) => setSaveAnyway(event.target.checked)} />
            Save anyway
          </label>
        </div>
      )}
      {gap === 0 && <p>The rows add up to the closing balance.</p>}

      <ul className="divide-y divide-rule border-y border-rule">
        {order.map((index) => {
          const row = statement.rows[index];
          const { match, transfer } = preview[index];
          const decision = decisions[index];
          const skipped = decision.action === "skip";
          const updating = match && decision.action === "auto";
          const pattern = offer(index);
          return (
            <li key={index} className="grid gap-2 py-3">
              <div className="flex items-start justify-between gap-4">
                <span className="min-w-0">
                  <span className="block break-words">{row.description || "No description"}</span>
                  <span className="block text-[0.9375rem] text-ink-soft">{formatDay(row.date)}</span>
                </span>
                <Amount value={row.amount} plus colour={row.amount > 0} />
              </div>
              {updating && <p className="text-[0.9375rem]">Updates your entry: {match.label || "no name"}, {formatDay(match.date)}</p>}
              {match && !skipped && (
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="size-5" checked={decision.action === "new"} onChange={(event) => change(index, { action: event.target.checked ? "new" : "auto" })} />
                  Not the same, add as new
                </label>
              )}
              {transfer && !skipped && (
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="size-5" checked={decision.transferWith === transfer.id} onChange={(event) => change(index, { transferWith: event.target.checked ? transfer.id : null })} />
                  Transfer {row.amount > 0 ? "from" : "to"} {transfer.accountName}, {formatDay(transfer.date)}
                </label>
              )}
              {!updating && !skipped && !decision.transferWith && (
                row.amount < 0 ? (
                  <CategorySelect label="Category" name={`category-${index}`} kind="expense" categories={categories} value={decision.categoryId ?? ""} onChange={(event) => choose(index, event.target.value || null)} />
                ) : (
                  <SelectField label="Category" name={`category-${index}`} value={decision.categoryId ?? ""} onChange={(event) => choose(index, event.target.value || null)}>
                    <option value="">Choose later</option>
                    {[...categories.filter((main) => main.kind === "income"), ...categories.filter((main) => main.kind === "expense")].map((main) => (
                      <optgroup key={main.id} label={main.kind === "expense" ? `Refund: ${main.name}` : main.name}>
                        {main.children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
                      </optgroup>
                    ))}
                  </SelectField>
                )
              )}
              {pattern && !skipped && !updating && !decision.transferWith && (
                remembered.includes(pattern) ? (
                  <p role="status">Rule saved for {pattern}.</p>
                ) : (
                  <Button look="plain" className="justify-self-start" onClick={() => void always(pattern, index)}>Always use this for {pattern}</Button>
                )
              )}
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" className="size-5" checked={skipped} onChange={(event) => change(index, { action: event.target.checked ? "skip" : "auto", transferWith: null })} />
                Skip this row
              </label>
            </li>
          );
        })}
      </ul>

      {result.message && <Notice>{result.message}</Notice>}
      <Button disabled={saving || (off && !saveAnyway)} onClick={save}>{saving ? "Saving…" : "Save import"}</Button>
    </div>
  );
}
