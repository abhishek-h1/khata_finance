"use client";

import { useState, useTransition } from "react";
import { Amount, Button, Ledger, LedgerRow, Notice, SelectField, TextField } from "@/components/ui";
import type { MainCategory } from "@/lib/data/categories";
import type { PreviewRow } from "@/lib/data/imports";
import type { CategoryRule } from "@/lib/data/rules";
import { formatDay } from "@/lib/domain/dates";
import { reconcile, type StatementRow } from "@/lib/domain/statement";
import { findHeader, guessMapping, signature, toRows, type Mapping } from "@/lib/import/layout";
import { loadColumns, rememberColumns, reviewRows } from "./actions";
import { Review } from "./review";

const MAX_BYTES = 5 * 1024 * 1024;
const FIELDS = [
  ["date", "Date"],
  ["description", "Description"],
  ["debit", "Money out"],
  ["credit", "Money in"],
  ["amount", "Single amount"],
  ["type", "Dr or Cr marker"],
  ["balance", "Balance"],
  ["reference", "Reference"],
] as const;

type Account = { id: string; name: string; kind: string };
type Loaded = { cells: string[][]; headerIndex: number; mapping: Partial<Mapping> };

const complete = (mapping: Partial<Mapping>): mapping is Mapping =>
  mapping.date !== undefined && mapping.description !== undefined && [mapping.debit, mapping.credit, mapping.amount].some((column) => column !== undefined);

export function ImportForm({ accounts, categories, rules }: { accounts: Account[]; categories: MainCategory[]; rules: CategoryRule[] }) {
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [checking, startChecking] = useTransition();
  const [accountId, setAccountId] = useState(accounts[0].id);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState("");
  const [chosen, setChosen] = useState<File | null>(null);
  const kind = accounts.find((account) => account.id === accountId)!.kind;

  async function open(file: File | null, forAccount: string) {
    setChosen(file);
    setPreview(null);
    setLoaded(null);
    setProblem("");
    if (!file) return;
    if (file.size > MAX_BYTES) return setProblem("This file is over 5 MB. Download a shorter period and try again.");
    try {
      const { readCells } = await import("@/lib/import/read-file");
      const cells = readCells(await file.arrayBuffer(), file.name);
      const headerIndex = findHeader(cells);
      if (headerIndex < 0) return setProblem("No column headings found. Use the Excel or CSV statement from your bank.");
      const saved = await loadColumns(forAccount, signature(cells[headerIndex]));
      setLoaded({ cells, headerIndex, mapping: saved ?? guessMapping(cells[headerIndex]) });
    } catch {
      setProblem("This file could not be read. Download it again as Excel or CSV.");
    }
  }

  function change(next: Partial<Mapping>) {
    setPreview(null);
    setLoaded({ ...loaded!, mapping: next });
    if (complete(next)) void rememberColumns(accountId, signature(loaded!.cells[loaded!.headerIndex]), next);
  }

  const header = loaded ? loaded.cells[loaded.headerIndex] : [];
  const mapping = loaded?.mapping ?? {};
  const statement = loaded && complete(mapping) ? toRows(loaded.cells, loaded.headerIndex, mapping, kind) : null;
  // A single unmarked column could mean either direction, so the person is asked.
  const unmarked =
    loaded && statement && mapping.debit === undefined && mapping.credit === undefined && mapping.type === undefined &&
    loaded.cells.slice(loaded.headerIndex + 1).every((line) => !/\b(dr|cr)\.?$/i.test(line[mapping.amount!] ?? ""));
  const gap =
    statement && statement.opening !== null && statement.closing !== null
      ? reconcile(statement.opening, statement.rows, statement.closing)
      : null;

  return (
    <div className="grid gap-5">
      <SelectField label="Account" name="account" value={accountId} onChange={(event) => { setAccountId(event.target.value); void open(chosen, event.target.value); }}>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </SelectField>
      <TextField label="Statement file" name="file" type="file" accept=".csv,.xls,.xlsx,.txt" hint="Excel or CSV, up to 5 MB. The file stays on your phone." onChange={(event) => void open(event.target.files?.[0] ?? null, accountId)} />
      {problem && <Notice>{problem}</Notice>}

      {loaded && (
        <details open={!statement}>
          <summary className="disclosure min-h-11 py-2 text-link">Columns</summary>
          <div className="grid gap-4 pt-2">
            {FIELDS.map(([field, label]) => (
              <SelectField
                key={field}
                label={label}
                name={field}
                value={mapping[field] ?? ""}
                onChange={(event) => change({ ...mapping, [field]: event.target.value === "" ? undefined : Number(event.target.value) })}
              >
                <option value="">Not in this file</option>
                {header.map((heading, column) => <option key={column} value={column}>{heading || `Column ${column + 1}`}</option>)}
              </SelectField>
            ))}
          </div>
        </details>
      )}
      {loaded && !statement && <Notice>Pick the date, description and amount columns.</Notice>}

      {statement && unmarked && (
        <fieldset className="grid gap-2 rounded bg-notice px-4 py-3">
          <legend className="font-semibold">Is this money spent?</legend>
          <ul>
            {statement.rows.slice(0, 3).map((row, index) => (
              <li key={index}>{row.description}: <Amount value={Math.abs(row.amount)} /></li>
            ))}
          </ul>
          <div className="flex gap-3">
            {[true, false].map((spent) => (
              <Button key={String(spent)} look={(mapping.flip ?? kind === "card") === spent ? "primary" : "plain"} aria-pressed={(mapping.flip ?? kind === "card") === spent} onClick={() => change({ ...mapping, flip: spent })}>
                {spent ? "Yes, spent" : "No, received"}
              </Button>
            ))}
          </div>
        </fieldset>
      )}

      {statement && preview ? (
        <Review accountId={accountId} accounts={accounts} fileName={chosen!.name} statement={statement} preview={preview} gap={gap} categories={categories} rules={rules} />
      ) : (
        statement && (
          <>
            {statement.rows.length > 0 && (
              <Button
                disabled={checking}
                onClick={() =>
                  startChecking(async () => {
                    try {
                      setPreview(await reviewRows(accountId, statement.rows));
                    } catch {
                      setProblem("These rows could not be checked. A statement can have at most 2,000 rows.");
                    }
                  })
                }
              >
                {checking ? "Checking…" : "Review and save"}
              </Button>
            )}
            <Preview rows={statement.rows} closing={statement.closing} gap={gap} />
          </>
        )
      )}
      {statement && statement.skipped.length > 0 && (
        <details>
          <summary className="disclosure min-h-11 py-2 text-link">Skipped lines ({statement.skipped.length})</summary>
          <ul>
            {statement.skipped.map((skip) => <li key={skip.line}>Line {skip.line}: {skip.reason}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function Preview({ rows, closing, gap }: { rows: StatementRow[]; closing: number | null; gap: number | null }) {
  if (rows.length === 0) return <Notice>No rows found. Check the columns.</Notice>;
  return (
    <>
      <div role="status">
        <p>{rows.length} rows, {formatDay(rows[0].date)} to {formatDay(rows[rows.length - 1].date)}. Nothing is saved yet.</p>
        {closing !== null && <p>Closing balance <Amount value={closing} className="font-semibold" /></p>}
        {gap !== null && <p>{gap === 0 ? "The rows add up to the closing balance." : <>The rows are out by <Amount value={Math.abs(gap)} />. Check the columns.</>}</p>}
      </div>
      <Ledger title="Preview">
        {rows.map((row, index) => (
          <LedgerRow key={index} title={row.description || "No description"} detail={formatDay(row.date)} value={<Amount value={row.amount} plus colour={row.amount > 0} />} />
        ))}
      </Ledger>
    </>
  );
}
