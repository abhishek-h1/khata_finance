# 13 What-if scenarios

**Goal:** add a trip, a gadget or a rent rise and see what it does to the forecast.

**Read first:** CLAUDE.md, `PlannedChange` and `changeInMonth` in `lib/domain/forecast.ts`, `lib/data/forecast.ts`, `app/(app)/forecast/`, and the `scenarios` and `scenarioChanges` tables.

## Build

1. `lib/data/scenarios.ts`: list scenarios with their changes; create, rename, delete, switch on or off; add, edit and delete changes; and `copyScenario`. Scenarios may be deleted for real, because no history depends on them.
2. A change has a name, "Spend more or less" or "Earn more or less", a positive amount, an optional category, one-time or recurring, a start month, and for recurring an optional end month and yearly increase in percent.
3. On the Forecast page, list the scenarios with a switch for each. The chart shows the current pace as a quiet line and the switched-on scenarios together as the main line.
4. A comparison table: current pace, each scenario alone, and all switched on together. Columns: balance after 12 months, difference from current pace, lowest balance and its month.
5. "Can I afford it?" on a one-time change: say in one sentence whether the lowest balance stays above the safety amount, and if not, the first start month within the next 12 when it would.

## Easy to get wrong

| The person chooses | Stored amount |
| --- | --- |
| Spend ₹5,000 more | -500000 |
| Spend ₹5,000 less | 500000 |
| Earn ₹5,000 more | 500000 |
| Earn ₹5,000 less | -500000 |

- A rent rise is the **extra** amount, not the new rent. Say so in the hint: "Rent going from ₹25,000 to ₹30,000 is ₹5,000 more".
- Scenarios never create transactions and never change real balances.
- The start month must be inside the forecast, and an end month cannot be before the start.
- Percent is stored in basis points: 5% is 500.
- Moving the start month later is only a suggestion. Do not change the saved scenario.

## Tests to add

The four signs above; a switched-off scenario changes nothing; two scenarios add together; the affordability answer finds the right month; copying a scenario leaves the original untouched when the copy is edited.

## Check it yourself

Recreate the example from the plan: ₹2,00,000 in the bank and ₹30,000 left each month. A ₹80,000 trip in month 4 should end at ₹4,80,000, a ₹5,000 rent rise from month 6 at ₹5,25,000, and both at ₹4,45,000.
