# 12 Forecast

**Goal:** show the bank balance for the next 12 months at the current rate of spending.

**Read first:** CLAUDE.md, `lib/domain/forecast.ts` with its comments and tests, `lib/data/recurring.ts`, `lib/data/reports.ts`, `lib/data/budgets.ts`, `lib/data/accounts.ts`.

**Do not change `lib/domain/forecast.ts`.** Your job is to give it the right numbers. If you think it is wrong, stop and say why.

## Build

1. `lib/data/forecast.ts` with `forecastInput(db, on)`, which gathers these:

| Input | Where it comes from |
| --- | --- |
| Balance now | Total value of active bank, cash and wallet accounts |
| Recurring | Active items that move money in or out of those accounts |
| Usual spending | `usualSpending` from the last three full **calendar** months of splits |
| `usualFromBank`, `usualOnCards` | Usual spending divided between bank and card in the same proportion as the last three months. With no history, treat it all as from the bank. |

2. The forecast starts next month, so first estimate the end of this month: balance now, plus recurring items still due and not yet recorded this month, plus `usualFromBank` for the share of the month left. That is `startBalance`. `cardDuesFirstMonth` is what all cards owe now plus `usualOnCards` for the share of the month left.
3. Replace the Forecast page. Cover: the balance in 12 months. Body: the lowest month, a line chart, and a table of months with opening, change and closing. Warn when the lowest balance is below `settings.safetyAmount`.
4. A "How this is worked out" `<details>` listing income, fixed costs, investments and usual spending by category. The person must be able to see why the number is what it is.
5. Use Recharts for the chart, loaded only on this page. Mark the lowest point and the safety amount. The table carries the same values for anyone who cannot see the chart.

## Easy to get wrong

- **Counting twice is the main risk.** Leave out of usual spending any transaction with a `recurringItemId`, and any whole subcategory that an active recurring expense covers.
- Recurring transfers: money to an investment, loan or other tracked account outside bank and cash is a cost to the bank balance, so it stays in. A transfer between two bank accounts nets to zero, so leave it out. Leave out recurring card bill payments too, because card spending is already covered.
- A recurring expense charged to a card still leaves the bank eventually. Keep it in the recurring list in its own month.
- `usualSpending` expects a `CategorySpend` for each split, with negative amounts and the `oneTime` flag.
- `firstFullMonth` is the first calendar month that began after the earliest transaction. If the earliest transaction is on the 1st, that month counts.
- Budgets apply only when there is under three months of history. Use one level for each category, never both main and sub.

## Tests to add

Build a small database for each: rent as a recurring item plus rent transactions is counted once; a SIP lowers the balance; a bank-to-bank transfer changes nothing; a one-time laptop does not raise usual spending; card spending appears a month later; under three months uses budgets.

## Check it yourself

Compare "How this is worked out" with what you know you earn and spend. If a line surprises you, tap through to its transactions.
