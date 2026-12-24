# 04 Transfers, card payments and balance fixes

**Goal:** move money between accounts without it looking like spending.

**Read first:** CLAUDE.md, `lib/data/transactions.ts`, `lib/data/accounts.ts`, and the `transfers` table.

## Build

1. `lib/data/transfers.ts`
   - `createTransfer(db, { fromAccountId, toAccountId, amount, date, note, categoryId })`. `amount` is positive. In one database transaction, insert the `transfers` row and two `transactions` of kind `transfer`: minus on the from account, plus on the to account, both with the same `transferId`.
   - `getTransfer`, `updateTransfer` and `deleteTransfer`, which always change both sides together.
   - `linkAsTransfer(db, firstId, secondId, categoryId?)` turns two existing transactions into a transfer: opposite amounts, different accounts, neither already linked. It deletes their splits and sets kind `transfer`. Prompt 08 uses it.
2. Work out the transfer `kind` from the to account: `card` gives `card_payment`, `investment` gives `investment`, anything else gives `account`.
3. `app/(app)/transfers/new/page.tsx`, `[id]/page.tsx` and `actions.ts`. Accept `?from=` and `?to=` so other screens can prefill it. Show the category only when the to account is an investment, using investment categories.
4. Balance fix on the account page: "Bank shows a different balance?" takes the real balance and saves one transaction of kind `adjustment` for the difference, dated today, with no splits. For cards and loans the person types what they owe as a positive number.
5. Show transfers and adjustments on the Spending page's day list in quiet text such as "HDFC Bank to Axis card", linking to the transfer page. They never enter the totals.

## Easy to get wrong

- Paying ₹5,000 to a card: bank -500000, card +500000, spending 0, net worth unchanged.
- A transfer to the same account is refused.
- An adjustment of zero saves nothing and says the balance already matches.
- Loan repayments: moving money to a loan account lowers what is owed. Interest is a separate expense.

## Tests to add

Card payment changes both balances and leaves `spendingByCategory` and net worth unchanged; editing and deleting affect both sides; `linkAsTransfer` refuses unequal amounts, the same account and already linked rows; an adjustment makes the balance equal the typed figure for a bank and for a card.

## Check it yourself

Pay part of a card bill from your bank account. Net worth should not move by a rupee.
