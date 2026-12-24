# 03 Spending list and editing

**Goal:** find, correct, split and delete transactions, and see where the month's money went.

**Read first:** CLAUDE.md, `lib/data/transactions.ts`, `app/(app)/spending/`, and `periodFor` in `lib/domain/dates.ts`.

## Build

1. Add to `lib/data/transactions.ts`:
   - `listTransactions(db, { from, to, accountId?, categoryId?, search?, needsCategory? })`, newest first, with account name and split category names. A main category filter includes all its subcategories.
   - `updateTransaction(db, id, input)`, which replaces the splits in one database transaction.
   - `deleteTransaction(db, id)`.
2. `lib/data/settings.ts` with `getSettings(db)`, which returns the one settings row.
3. `lib/data/reports.ts` with `spendingByCategory(db, { from, to })`. It returns main categories with totals, their subcategories, and one "Needs a category" line. Amounts keep the sign rule, so spending is negative.
4. Replace the Spending page. Cover: total spent this period, with previous and next links (`?start=YYYY-MM-DD`). Body: category totals that open to subcategories, then transactions grouped by day. Put search and filters in a `<details>`, stored in the URL.
5. `app/(app)/spending/[id]/page.tsx` for editing, with a "Split" option of two or more category and amount pairs. Show what is left to assign as the person types.
6. Rows without a category say "Needs a category" and link to the edit page.

## Easy to get wrong

- Periods come from `periodFor(day, settings.monthStartDay)`, not calendar months.
- `spendingByCategory` includes only `expense` transactions. Refunds reduce the total. Transfers, income and adjustments are excluded.
- A transaction with a `transferId` cannot be edited or deleted on this page. Say "Edit the transfer instead". Prompt 04 builds that page.
- In a split the person types positive amounts; each split takes the sign of the transaction.
- Changing the amount of a split transaction must make them fix the split before saving.
- Deleting asks for confirmation.

## Tests to add

A split counts in both categories; a refund lowers its category; income and transfers are excluded; a main category filter finds subcategory spending; period edges include both the first and last day; a failed update leaves the old splits in place.

## Check it yourself

Split a ₹2,000 order into ₹1,500 groceries and ₹500 personal care. Both totals should change, and the period total should stay the same.
