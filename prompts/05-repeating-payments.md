# 05 Repeating payments

**Goal:** list salary, rent, EMIs, SIPs and subscriptions once, and record each one with a tap when it happens.

**Read first:** CLAUDE.md, the accounts example, `lib/data/transfers.ts`, `recurringInMonth` in `lib/domain/forecast.ts`, and the `recurringItems` table.

## Build

1. `lib/domain/recurring.ts` with a pure function `dueDates(item, from, to)`, which returns every due date in the range, both ends included. The day of the month comes from `startDate`; use `dayInMonth` so the 31st becomes the 28th in February. Use `recurringInMonth` to decide which months count.
2. `lib/data/recurring.ts`: list, create, update, `setRecurringActive`, and
   - `upcoming(db, from, to)` returns each due date with its item and whether it is already recorded.
   - `recordRecurring(db, itemId, dueDate, { amount, date })` creates the transaction or the transfer, with `source: "recurring"` and `recurringItemId` set.
3. `app/(app)/bills/repeating/` with a list, `new`, `[id]` and `actions.ts`. The form asks for a name, type (spending, income or transfer), positive amount, account, to account for transfers, category, how often, first due date, optional end date, and reminder days.
4. On the Bills page: the next 30 days in date order, each with "Record it". Tapping opens a small form with the amount and date filled in, because electricity bills vary.

## Easy to get wrong

- Store a signed amount: spending negative, income positive, transfer **negative** (money leaving `accountId`).
- "Already recorded" means a transaction with that `recurringItemId` dated within 10 days either side of the due date. A monthly item must not match last month's.
- Recording twice for the same due date is refused.
- For a transfer, set `recurringItemId` on the outgoing side only.
- An inactive item, or one past its end date, never appears.

## Tests to add

31st in a short month; quarterly and yearly dates; range ends included; end date respected; recording a SIP creates a two-sided transfer; the second recording is refused; a changed amount is saved without changing the item.

## Check it yourself

Add your rent and salary. Record this month's rent for a slightly different amount, and check that next month still shows the original.
