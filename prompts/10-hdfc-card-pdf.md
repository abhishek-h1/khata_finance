# 10 HDFC card PDF

**Goal:** read a password-protected HDFC credit card statement in the browser and send its rows through the existing review.

**Read first:** CLAUDE.md, `lib/import/`, `lib/data/imports.ts`, `lib/data/card-bills.ts`, and the source of https://github.com/midlajc/statement-parser, which is MIT licensed and reads old and new HDFC layouts. If you reuse its code, keep its copyright notice in the file.

**Needs:** `samples/hdfc-card.pdf`, or `samples/hdfc-card.txt` made with step 2 and then masked. If neither is there, do step 2, explain how to make the text file, and stop.

## Build

1. Add `pdfjs-dist`, loaded with `await import()` and with its worker served from this app, not from another site.
2. `scripts/pdf-text.ts`: run on the person's own computer to turn a PDF into positioned text lines in a file. It asks for the password at the prompt; it never takes it as an argument or prints it.
3. `lib/import/pdf-lines.ts`: extract text items and group them into lines by vertical position, ordered left to right.
4. `lib/import/hdfc-card.ts`: a pure function from lines to `{ rows, skipped, totalDue, minimumDue, dueDate, periodEnd }`.
5. In the import screen, ask for the password when the file needs one, with a clear message if it is wrong. Then use the same review as spreadsheets.
6. After saving, offer to save the bill with `saveStatement`.

## Easy to get wrong

- The password stays in memory only. Never store, log or send it.
- Purchases are positive in the PDF, so flip them: purchase negative, payment or refund (marked Cr or with a plus sign) positive.
- For foreign purchases use the rupee amount, not the foreign one.
- Reward points columns look like amounts. Do not read them as money.
- The printed totals are the check. New purchases minus payments and refunds, plus the previous balance, must equal the total due. If not, show the gap; do not guess.
- A PDF with no text is a scan. Say it can't be read and suggest entering the bill by hand.

## Tests to add

Made-up lines in the same shape as each layout: a purchase, a refund, a payment, a foreign purchase, a long description wrapped over two lines, and a page header in the middle of the list.

## Check it yourself

Import a real bill. The total due should match the PDF exactly, and every page's rows should be there.
