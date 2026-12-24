# Build prompts

Each file is one piece of work for one fresh Claude Code session. Do them in order, because later ones use functions the earlier ones create.

## How to run one

```bash
claude --model sonnet
```

Then type: `Do prompts/01-categories.md. Follow CLAUDE.md.`

Afterwards:

1. Do the "Check it yourself" steps in the prompt. They take a few minutes and catch what tests miss.
2. Commit: `git add . && git commit -m "01 categories"`. If a step goes wrong, you can return to the last good commit.
3. Start a **new** session for the next prompt, so old context does not confuse a small model.

If a model fails the same check twice, stop it, go back to the last commit, and run the same prompt with `--model opus`.

## The list

| Done | Prompt | Model | Needs |
| --- | --- | --- | --- |
| [x] | 01 Categories | haiku | |
| [x] | 02 Add spending and income | sonnet | 01 |
| [x] | 03 Spending list and editing | sonnet | 02 |
| [x] | 04 Transfers, card payments and balance fixes | sonnet | 03 |
| [x] | 05 Repeating payments | haiku | 04 |
| [x] | 06 Card bills | sonnet | 05 |
| [x] | 07 Read a spreadsheet statement | sonnet | 01, sample files |
| [x] | 08 Review and save an import | sonnet | 04, 07 |
| [x] | 09 Category rules | haiku | 08 |
| [ ] | 10 HDFC card PDF | sonnet | 08, sample file |
| [x] | 11 Budgets | haiku | 03 |
| [x] | 12 Forecast | sonnet | 06, 11 |
| [x] | 13 What-if scenarios | sonnet | 12 |
| [x] | 14 Net worth | haiku | 04 |
| [x] | 15 Home screen and settings | sonnet | 06, 11, 14 |
| [ ] | 16 Reminders and the daily job | sonnet | 06, 14, app online |
| [ ] | 17 Export, backup and restore | sonnet | 16 |
| [ ] | 18 Final review | opus | all |

Use sonnet wherever haiku is listed if you would rather not switch.

## Later, once the app is in daily use

Demat statement import, Zerodha refresh, fund prices, EPF passbook import, bank SMS capture, subscription finder and the assistant are not written up yet. They depend on how the first version works in practice.
