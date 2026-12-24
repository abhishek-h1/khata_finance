# 15 Home screen and settings

**Goal:** answer "what can I safely spend?" the moment the app opens.

**Read first:** CLAUDE.md, `safeToSpend` in `lib/domain/net-worth.ts`, `lib/data/recurring.ts`, `lib/data/card-bills.ts`, `lib/data/budgets.ts`, `lib/data/settings.ts`, `app/(app)/page.tsx`.

## Build

1. `lib/data/home.ts` with `homeSummary(db, on)`, which returns:
   - `bankAndCash`: total value of active bank, cash and wallet accounts
   - `cardDues`: everything owed on cards now, as a positive number
   - `plannedBeforeSalary`: recurring money going out, not yet recorded, from today up to the day before the next salary
   - `safe`: the result of `safeToSpend`
   - the next five bills, budgets that are over or need watching, and the count of transactions needing a category
2. Home page. Cover: safe to spend, large, with "until 28 Jan" beside it. A `<details>` shows the sum behind it. Body, in this order: overdue and upcoming bills, transactions needing a category, budgets needing attention, account balances. Hide any section with nothing in it.
3. `app/(app)/settings/`: month start day, safety amount, sign out, and links to categories, rules and import history. Link it from the Home cover.
4. Sign out through Better Auth, then go to `/sign-in`.

## Easy to get wrong

- The next salary is the next `monthStartDay` after today. On salary day itself, it is next month's.
- Leave out of `plannedBeforeSalary` any recurring item charged to a card and any card bill payment. `cardDues` already covers cards.
- Leave out transfers between bank accounts.
- If safe to spend is negative, say "Short by ₹4,200" instead of a minus figure, and list what to look at.
- Before any recurring item exists, say the figure is incomplete and link to adding salary and rent.

## Tests to add

The sum with one bank, one card and one rent item; a card subscription is not counted twice; an already recorded bill is left out; salary-day edge; a negative result.

## Check it yourself

Work out safe to spend by hand once, with your real accounts. It should match.
