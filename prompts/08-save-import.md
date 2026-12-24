# 08 Review and save an import

**Goal:** review statement rows, update matching manual entries, add the rest, and be able to undo it all.

**Read first:** CLAUDE.md, `lib/domain/statement.ts` and its tests, `app/(app)/import/`, `lib/data/transfers.ts`, and the `importBatches` and `importChanges` tables.

## Build

1. `lib/data/imports.ts`
   - `previewImport(db, accountId, rows)`: works out `fingerprints`, runs `matchRows` against that account's transactions within three days of the statement's dates, and adds a suggested transfer where one exists (below).
   - `saveImport(db, { accountId, fileName, rows, opening, closing, decisions })`: does everything in one database transaction and returns the counts.
   - `undoImport(db, batchId)`
   - `listImports(db)`
2. What saving does for each row:

| Row | Action |
| --- | --- |
| duplicate | Nothing. Count it. |
| match | Copy the old transaction and its splits to `importChanges.previous`, then set date, reference, fingerprint and batch from the bank. Keep the person's merchant, category, note and one-time flag. |
| new | Insert with `source: "import"`, one split, and the category the person chose, or none. |
| transfer | Insert the row, then `linkAsTransfer` with the other account's transaction. |
| skipped by the person | Nothing. |

3. Suggested transfer: a transaction in **another** account with the exact opposite amount within three days, not already linked. The usual case is a card bill payment that appears in both statements. The person confirms it; never link automatically.
4. Review screen, continuing the import page: a summary line, the balance check, then rows needing attention first. Each new row has a category dropdown and a skip option. Matches show the entry they will update, with "Not the same, add as new".
5. Balance check with `reconcile`. If the gap is not zero, show the amount and require a tick on "Save anyway".
6. An import history at `/import/history`, with "Undo this import".

## Easy to get wrong

- Work out fingerprints and matches again on the server when saving. Never trust statuses sent by the browser.
- Validate every row on the server with zod: date, whole-number amount, description under 300 characters, at most 2,000 rows.
- Saving twice, or double-tapping, must add nothing the second time. The unique `fingerprint` column is the safety net.
- Undo removes added transactions, restores matched ones exactly including splits, and turns linked transfers back into what they were before. Set `undoneAt`; do not delete the batch. If a row was edited after the import, warn before undoing.
- Undoing twice is refused.

## Tests to add

Import then import again adds nothing; a manual entry is updated, not duplicated, and keeps its category; undo returns every table to its earlier contents, compared row by row; a card payment seen from both sides becomes one transfer with zero spending; a failure halfway saves nothing.

## Check it yourself

Enter three purchases by hand, then import the real month that contains them. They should appear as matches, and the account balance should equal the bank's.
