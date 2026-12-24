import { and, desc, eq, gte, inArray, lte, ne } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { accounts, categories, importBatches, importChanges, transactions, transactionSplits, transfers } from "@/lib/db/schema";
import { addDays, daysBetween, type Day } from "@/lib/domain/dates";
import type { Decision } from "@/lib/domain/import-form";
import type { Paise } from "@/lib/domain/money";
import { fingerprints, maskNumbers, matchRows, reconcile, type StatementRow } from "@/lib/domain/statement";
import { createTransaction, TransactionError, type Split, type Transaction } from "./transactions";
import { linkAsTransfer } from "./transfers";

export type OtherEntry = { id: string; date: Day; label: string };
export type PreviewRow = {
  status: "new" | "match" | "duplicate";
  /** The entry that would be updated. */
  match: OtherEntry | null;
  /** The other side of a likely transfer, in another account. */
  transfer: (OtherEntry & { accountName: string }) | null;
};

const clean = (rows: StatementRow[]) => rows.map((row) => ({ ...row, description: maskNumbers(row.description) }));

/** Compares statement rows with what is already recorded. Nothing is changed. */
export async function previewImport(db: Db, accountId: string, input: StatementRow[]): Promise<PreviewRow[]> {
  if (!input.length) return [];
  const rows = clean(input);
  const prints = fingerprints(accountId, rows);
  const dates = rows.map((row) => row.date).sort();
  const from = addDays(dates[0], -3);
  const to = addDays(dates[dates.length - 1], 3);

  const [nearby, imported] = await Promise.all([
    db
      .select({ entry: transactions, accountName: accounts.name })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(gte(transactions.date, from), lte(transactions.date, to), ne(transactions.kind, "adjustment"))),
    // Looked up separately, in case the date of an imported entry was changed afterwards.
    db.select().from(transactions).where(inArray(transactions.fingerprint, prints)),
  ]);
  const own = new Map([...nearby.map(({ entry }) => entry).filter((entry) => entry.accountId === accountId), ...imported].map((entry) => [entry.id, entry]));
  const results = matchRows(prints, rows, [...own.values()]);

  const used = new Set<string>();
  return rows.map((row, index) => {
    const result = results[index];
    const found = result.status === "match" ? own.get(result.transactionId)! : null;
    let transfer: PreviewRow["transfer"] = null;
    if (result.status === "new") {
      const gap = (date: Day) => Math.abs(daysBetween(date, row.date));
      const other = nearby
        .filter(({ entry }) => entry.accountId !== accountId && !entry.transferId && entry.amount === -row.amount && gap(entry.date) <= 3 && !used.has(entry.id))
        .sort((a, b) => gap(a.entry.date) - gap(b.entry.date))[0];
      if (other) {
        used.add(other.entry.id);
        transfer = { id: other.entry.id, date: other.entry.date, label: other.entry.merchant, accountName: other.accountName };
      }
    }
    return { status: result.status, match: found && { id: found.id, date: found.date, label: found.merchant }, transfer };
  });
}

/** A transaction and its splits, as kept for undoing. */
type Snapshot = Omit<Transaction, "createdAt"> & { createdAt: string; splits: Split[] };
type Change = { before: Snapshot | null; after: Snapshot };

async function snapshot(db: Db, id: string): Promise<Snapshot | null> {
  const [row] = await db.select().from(transactions).where(eq(transactions.id, id));
  if (!row) return null;
  const splits = await db.select().from(transactionSplits).where(eq(transactionSplits.transactionId, id));
  return { ...row, createdAt: row.createdAt.toISOString(), splits };
}

export type ImportCounts = { added: number; matched: number; duplicate: number; skipped: number };

export async function saveImport(
  db: Db,
  input: {
    accountId: string;
    fileName: string;
    rows: StatementRow[];
    opening: Paise | null;
    closing: Paise | null;
    decisions: Decision[];
    saveAnyway?: boolean;
  },
): Promise<ImportCounts> {
  const rows = clean(input.rows);
  if (input.decisions.length !== rows.length) throw new TransactionError("Review the rows again before saving.");
  if (input.opening !== null && input.closing !== null && reconcile(input.opening, rows, input.closing) !== 0 && !input.saveAnyway) {
    throw new TransactionError("The rows do not add up to the closing balance. Tick “Save anyway” to continue.");
  }
  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(accounts).where(eq(accounts.id, input.accountId));
    if (!account || account.archived || (account.kind !== "bank" && account.kind !== "card")) {
      throw new TransactionError("Pick a bank account or a card.");
    }
    // Worked out again here: what the browser says about a row is not trusted.
    const preview = await previewImport(tx, account.id, rows);
    const prints = fingerprints(account.id, rows);
    const counts: ImportCounts = { added: 0, matched: 0, duplicate: 0, skipped: 0 };
    const [batch] = await tx
      .insert(importBatches)
      .values({ accountId: account.id, fileName: input.fileName, openingBalance: input.opening, closingBalance: input.closing })
      .returning({ id: importBatches.id });
    const remember = (before: Snapshot | null, after: Snapshot) =>
      tx.insert(importChanges).values({ batchId: batch.id, transactionId: after.id, previous: { before, after } satisfies Change });

    for (const [index, row] of rows.entries()) {
      const { status, match, transfer } = preview[index];
      const choice = input.decisions[index];
      const bank = { reference: row.reference, fingerprint: prints[index], importBatchId: batch.id };
      if (status === "duplicate") {
        counts.duplicate += 1;
      } else if (choice.action === "skip") {
        counts.skipped += 1;
      } else if (match && choice.action !== "new") {
        const before = await snapshot(tx, match.id);
        await tx.update(transactions).set({ ...bank, date: row.date }).where(eq(transactions.id, match.id));
        await remember(before, (await snapshot(tx, match.id))!);
        counts.matched += 1;
      } else {
        const partner = choice.transferWith && transfer?.id === choice.transferWith ? transfer.id : null;
        if (choice.transferWith && !partner) throw new TransactionError("A transfer you picked is no longer available. Review again.");
        const chosen = !partner && choice.categoryId
          ? (await tx.select().from(categories).where(eq(categories.id, choice.categoryId)))[0]
          : null;
        // Money back on a card, or into a spending category, is a refund.
        const kind = row.amount < 0 ? "expense" : chosen ? (chosen.kind === "expense" ? "expense" : "income") : account.kind === "card" ? "expense" : "income";
        const id = await createTransaction(tx, {
          accountId: account.id,
          date: row.date,
          amount: row.amount,
          kind,
          merchant: row.description,
          note: "",
          oneTime: false,
          splits: [{ categoryId: chosen?.id ?? null, amount: row.amount }],
        });
        await tx.update(transactions).set({ ...bank, source: "import" }).where(eq(transactions.id, id));
        if (partner) {
          const before = await snapshot(tx, partner);
          await linkAsTransfer(tx, id, partner);
          await remember(before, (await snapshot(tx, partner))!);
        }
        await remember(null, (await snapshot(tx, id))!);
        counts.added += 1;
      }
    }

    // Importing the same file again leaves no entry in the history.
    if (counts.added + counts.matched === 0) await tx.delete(importBatches).where(eq(importBatches.id, batch.id));
    else {
      await tx
        .update(importBatches)
        .set({ addedCount: counts.added, matchedCount: counts.matched, duplicateCount: counts.duplicate })
        .where(eq(importBatches.id, batch.id));
    }
    return counts;
  });
}

/** The fields a person can change, in a fixed order, because jsonb does not keep key order. */
const editable = (row: Snapshot) =>
  JSON.stringify([
    row.accountId, row.date, row.amount, row.kind, row.merchant, row.note, row.oneTime, row.transferId,
    row.splits.map((split) => `${split.categoryId}:${split.amount}`).sort(),
  ]);

/** Returns "edited" and changes nothing when rows were changed since the import, unless `force`. */
export async function undoImport(db: Db, batchId: string, force = false): Promise<"undone" | "edited"> {
  return db.transaction(async (tx) => {
    const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId));
    if (!batch) throw new TransactionError("This import no longer exists.");
    if (batch.undoneAt) throw new TransactionError("This import is already undone.");

    const changes = (await tx.select().from(importChanges).where(eq(importChanges.batchId, batchId))).map((row) => ({
      id: row.transactionId,
      ...(row.previous as Change),
    }));
    let edited = changes.filter((change) => change.before === null).length < batch.addedCount;
    for (const change of changes) {
      const now = (await snapshot(tx, change.id))!;
      if (now.transferId && now.transferId !== change.after.transferId) {
        throw new TransactionError("A row from this import was later made into a transfer. Delete that transfer or undo the later import first.");
      }
      if (editable(now) !== editable(change.after)) edited = true;
    }
    if (edited && !force) return "edited";

    const linked = changes.flatMap((change) =>
      change.after.transferId && change.after.transferId !== change.before?.transferId ? [change.after.transferId] : [],
    );
    if (linked.length) await tx.update(transactions).set({ transferId: null }).where(inArray(transactions.transferId, linked));
    for (const { id, before } of changes) {
      if (!before) {
        await tx.delete(transactions).where(eq(transactions.id, id));
        continue;
      }
      const { splits, createdAt, ...values } = before;
      await tx.update(transactions).set({ ...values, createdAt: new Date(createdAt) }).where(eq(transactions.id, id));
      await tx.delete(transactionSplits).where(eq(transactionSplits.transactionId, id));
      if (splits.length) await tx.insert(transactionSplits).values(splits);
    }
    if (linked.length) await tx.delete(transfers).where(inArray(transfers.id, linked));
    await tx.update(importBatches).set({ undoneAt: new Date() }).where(eq(importBatches.id, batchId));
    return "undone";
  });
}

export async function listImports(db: Db): Promise<(typeof importBatches.$inferSelect & { accountName: string })[]> {
  const rows = await db
    .select({ batch: importBatches, accountName: accounts.name })
    .from(importBatches)
    .innerJoin(accounts, eq(importBatches.accountId, accounts.id))
    .orderBy(desc(importBatches.createdAt));
  return rows.map(({ batch, accountName }) => ({ ...batch, accountName }));
}
