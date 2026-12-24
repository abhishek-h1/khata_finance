# 14 Net worth

**Goal:** see everything owned and owed, with typed-in values for demat, PPF, EPF and loans.

**Read first:** CLAUDE.md, `lib/domain/net-worth.ts` and its tests, `lib/data/accounts.ts`, and the `valuations` and `netWorthSnapshots` tables.

## Build

1. `lib/data/valuations.ts`: `listValuations(db, accountId)`, `setValuation(db, accountId, date, value)`, which updates the row if that date exists, and `deleteValuation`.
2. `lib/data/net-worth.ts`
   - `netWorthOn(db, day)`, using `listAccounts` and `netWorth`.
   - `takeSnapshot(db, day)`: insert or update that day's row. Prompt 16 calls it daily.
   - `netWorthHistory(db)`: every snapshot, oldest first.
3. On an investment or loan account page: "Update value" with an amount and a date, and a list of past values.
4. `app/(app)/net-worth/page.tsx`, linked from the net worth figure on the Accounts page: total, owned and owed, a breakdown by kind, how old each typed-in value is, and a line chart once there are two or more snapshots.
5. Saving a valuation also takes today's snapshot.

## Easy to get wrong

- A valuation on a date replaces everything up to and including that date. Money moved in later is added on top. `accountValue` already does this.
- For a loan the person types what they owe as a positive number, and it is stored as negative.
- Show "Updated 40 days ago" in plain text; after 45 days, ask for a new value.
- Money moved into an investment must not change net worth on the day it moves.
- Snapshots are a record of what was known that day. Do not rewrite old ones.

## Tests to add

A SIP after a valuation adds to it; a loan lowers net worth; two snapshots on one day leave one row; a deleted valuation falls back to the one before.

## Check it yourself

Add accounts for Anand Rathi, Zerodha, PPF and EPF with today's values. The total should match your own sum.
