# 11 Budgets

**Goal:** set monthly limits and see which categories are on track.

**Read first:** CLAUDE.md, `lib/data/reports.ts`, `lib/data/categories.ts`, and the `budgets` table.

## Build

1. `lib/domain/budget.ts` with a pure `budgetStatus({ limit, spent, daysPassed, daysTotal })`. All amounts are positive. It returns `left`, `state` and `perDayLeft`. The state is:
   - `over` when spent is more than the limit
   - `watch` when spent is ahead of the days passed by more than 10% of the limit
   - `fine` otherwise
2. `lib/data/budgets.ts`: `budgetsFor(db, month)` returns the latest limit on or before that month for each category; `setBudget(db, categoryId, month, amount)`; `removeBudget`, which saves an amount of 0 from that month on.
3. `app/(app)/budgets/` with the list, an edit form and `actions.ts`. Each row shows spent, limit and what is left, with a thin bar and the state in words.
4. Next to the amount field, show the last three periods' average as a suggestion.
5. Link to it from the Spending page.

## Easy to get wrong

- A budget on a main category covers all its subcategories. If a subcategory also has its own budget, show both, but count the money once in the overall total: use the main category's limit where there is one.
- `fromMonth` is the month the period **starts** in. With a month start day of 28, the period from 28 Dec to 27 Jan is `2026-12`.
- Changing a budget now must not change what past months show.
- A limit of 0 means no budget.
- Only expense categories can have one.
- The bar must not be the only sign of trouble; the words carry the meaning.

## Tests to add

Each state at its exact edge; an old month keeps its old limit; a main and subcategory budget are not double counted; a refund lowers spent.

## Check it yourself

Set a food budget below what you have already spent this month. It should say so clearly.
