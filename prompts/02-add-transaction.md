# 02 Add spending and income

**Goal:** record a purchase in about five seconds on a phone.

**Read first:** CLAUDE.md, the accounts example, `lib/data/categories.ts`, `components/category-select.tsx`, and the `transactions` and `transactionSplits` tables.

## Build

1. `lib/domain/transaction-form.ts`: a zod form with `amount` (positive rupees), `kind` (`expense` or `income`), `refund` (checkbox), `accountId`, `categoryId` (blank allowed), `date`, `merchant`, `note`, `oneTime`. Its output has a **signed** amount.
2. `lib/data/transactions.ts`
   - `createTransaction(db, input)` where input has the signed amount, the fields above and `splits: { categoryId: string | null; amount }[]`. Insert the transaction and its splits in one `db.transaction`. Throw if the splits do not add up.
   - `getTransaction(db, id)` returns the transaction with its splits.
   - `recentMerchants(db, limit)` returns the latest different merchants, each with its last category and account.
3. `app/(app)/spending/new/page.tsx` and `app/(app)/spending/actions.ts`. Field order: amount (focused, `inputMode="decimal"`, large), recent merchants as tappable buttons that fill merchant, category and account, then category, account, date (today), and a "More" `<details>` holding note, refund and one-time.
4. An "Add" button in the cover of the Home and Spending pages.
5. Offer only active accounts of kind bank, card, cash and wallet. Preselect the account used last.

## Easy to get wrong

| What the person enters | Stored amount |
| --- | --- |
| Expense ₹500 | -50000 |
| Refund ₹500 (kind stays `expense`) | 50000 |
| Income ₹500 | 50000 |

- Reject ₹0.
- The category must match the kind: expense categories for spending, income categories for income. Check this on the server too.
- Changing between spending and income must clear a category that no longer fits.
- Label the checkbox "One-time purchase" with the hint "Left out of your usual spending in the forecast".

## Tests to add

The three rows above; ₹0 rejected; splits that do not add up are refused and leave nothing saved; wrong-kind category refused; the account value falls by the right amount after an expense, using `listAccounts`; recent merchants are unique and newest first.

## Check it yourself

On your phone or a 390px window, add a ₹120 coffee on a card. The card's balance should go down by ₹120, and the bank's should not move.
