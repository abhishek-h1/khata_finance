# 06 Card bills

**Goal:** know what each card bill is, when it is due and whether it is paid.

**Read first:** CLAUDE.md, `lib/domain/cards.ts` and its tests, `lib/data/transfers.ts`, `app/(app)/bills/`, and the `cardStatements` table.

## Build

1. `lib/data/card-bills.ts`
   - `openCycle(db, account, on)`: the current cycle from `cycleFor(on, billingDay, dueDay)` and the total charged in it so far.
   - `expectedBill(db, account, cycle)`: what the card owes at the end of `cycle.end`, as a positive number, never below 0. Use `accountValue`.
   - `saveStatement(db, { accountId, periodEnd, totalDue, minimumDue, dueDate })`: insert, or update the row with the same `periodEnd`.
   - `listBills(db, on)`: for each active card, the latest saved statements with amount paid, amount left and `billStatus`.
2. Amount paid on a bill is the total of positive `transfer` transactions on that card dated after `periodEnd` and up to the next bill's `periodEnd`.
3. On the Bills page, above the repeating payments, show each card: "New charges since 15 Jan", the latest bill, its due date, its status in words, and "Pay this bill". That opens `/transfers/new` with the card filled in and the amount left as the amount; add an `?amount=` option to that page.
4. When a cycle has closed and no statement is saved, offer "Add the bill for 16 Dec to 15 Jan" with the expected amount filled in. If the person types a different figure, show the gap and link to that period's transactions.
5. A card page at `app/(app)/bills/[accountId]/page.tsx` listing past bills and the transactions in each.

## Easy to get wrong

- Bill amounts in `cardStatements` are **positive**, unlike balances.
- A refund on the card lowers the bill but is not a payment. Only transfers count as payments.
- A swipe on the billing day belongs to the bill that closes that day.
- A bill of zero, or a card in credit, shows "Nothing to pay".

## Tests to add

Bill day edges; a refund lowers the expected bill and is not counted as payment; part-paid, paid, due and overdue; overpaying does not show a negative amount left; saving the same period twice updates it.

## Check it yourself

Enter one real card bill. The expected amount should match it to the rupee once all that cycle's charges are in.
