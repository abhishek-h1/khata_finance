# 07 Read a spreadsheet statement

**Goal:** turn an SBI, HDFC or Axis card file into clean rows in the browser. Nothing is saved in this prompt.

**Read first:** CLAUDE.md, `lib/domain/statement.ts` and its tests, `samples/README.md`, and the files in `samples/`. If no sample files are there, stop and ask for them. Do not invent a bank's layout.

## Build

1. Install SheetJS from its own site, because the copy on npm is outdated: `npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`. If a newer version is listed at docs.sheetjs.com, use that.
2. `lib/import/read-file.ts`: `readCells(file: ArrayBuffer, name: string): string[][]`. Handle real Excel files, CSV, and tab-separated or HTML text saved with an `.xls` ending, which some banks do. Read cells as displayed text, not as converted dates.
3. `lib/import/layout.ts`, all pure functions:
   - `findHeader(cells)`: the first row containing a date-like heading and an amount, debit or credit heading.
   - `guessMapping(header)`: `{ date, description, reference?, debit?, credit?, amount?, type?, balance? }` as column numbers.
   - `signature(header)`: lower-cased headings joined with `|`.
   - `toRows(cells, headerIndex, mapping, accountKind)`: returns `{ rows: StatementRow[], skipped: { line, reason }[], opening, closing }`.
4. `app/(app)/import/page.tsx` with a client component: choose the account, choose the file, see the detected columns with a dropdown for each, and a preview of the rows. Refuse files over 5 MB.
5. Remember a corrected mapping: `lib/data/import-layouts.ts` with `getLayout` and `saveLayout`, using the `importLayouts` table.
6. Import SheetJS with `await import()` inside the component so it does not slow other screens.

## Easy to get wrong

- Use `parseStatementDate` and `parseStatementAmount`. Do not write new parsers.
- The debit column is money out, so negative; the credit column is money in, so positive. This holds for cards too. A card file with one amount column and a Dr/Cr marker also works this way.
- If a card file has one plain amount column with no marker, purchases are positive in the file and must be flipped. Show the person three sample rows and ask "Is this money spent?"
- A blank debit cell means "use the credit cell", not zero.
- Skip totals, blank lines and footers, and list what was skipped with the reason. Never drop a line silently.
- Statements may run newest first. Return rows oldest first, keeping the order within a day.
- Work out `opening` from the first row's balance minus its amount when the file has a balance column.
- The file itself is never sent to the server or logged.
- Run `maskNumbers` on every description.

## Tests to add

One test per sample layout, using small **made-up** rows in the same shape as the samples. Never commit real rows. Also: newest-first files, a footer line, a two-digit year, and quoted commas.

## Check it yourself

Load each real file. The number of rows and the closing balance should match what the bank shows.
