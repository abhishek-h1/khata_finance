@AGENTS.md

# Khata

A personal budgeting app for one person in India. Next.js App Router, TypeScript, Tailwind 4, Drizzle, Postgres (Neon), Better Auth. Installed on an iPhone home screen, so design for a 390px wide screen first.

Work comes as numbered files in `prompts/`. Do exactly one per session. Do not start the next one.

## Commands

- `npm run dev` starts the app. With no `DATABASE_URL` it uses a local database in `.data/`.
- `npm run check` runs lint, type check and all tests. It must pass before you say you are done.
- `npm run db:generate` makes a migration after a change to `lib/db/schema.ts`. Never edit an existing file in `drizzle/`.

## Where things go

| Folder | What belongs there |
| --- | --- |
| `lib/domain/` | Pure functions with no database, no React and no clock. All money rules live here. |
| `lib/data/` | Database reads and writes. Every function takes `db` as its first argument. |
| `app/(app)/<screen>/page.tsx` | Server components: check the user, load data, draw. |
| `app/(app)/<screen>/actions.ts` | Server actions: check the user, validate, call `lib/data`, revalidate, redirect. |
| `components/ui.tsx` | Shared building blocks. Use these before writing new ones. |
| `tests/unit/` | Tests. Database tests use `testDb()` from `tests/db.ts`. |

**Copy the accounts feature.** It is the finished example of every layer: `lib/domain/account-form.ts`, `lib/data/accounts.ts`, `app/(app)/accounts/`, `tests/unit/accounts.test.ts`. Read those four before writing any feature.

## Rules that must never break

1. **Money is whole paise.** Use `parseRupees`, `formatPaise` and `<Amount>`. No decimals, no `toFixed` on stored values, no `parseFloat`.
2. **One sign rule.** Money into an account is positive, money out is negative. A purchase of ₹500 is `-50000`, on a card too. What you owe on a card is a negative balance.
3. **People never type a minus sign.** Forms take positive amounts and the code applies the sign.
4. **A card swipe is spending. Paying the card bill is a transfer.** Transfers never count as spending or income.
5. **Investing is a transfer too.** It is not spending.
6. **A refund is an `expense` with a positive amount,** in the original category.
7. **Splits add up.** Every `expense` and `income` has at least one split and the splits sum to the transaction amount. Transfers and adjustments have none.
8. **Spending totals** are the sum of splits whose transaction kind is `expense`. Nothing else.
9. **Dates are `YYYY-MM-DD` strings.** Use `lib/domain/dates.ts`. Get the current day only from `today()`, which uses India time. Never do date maths with `new Date()`.
10. **Balances are calculated,** never stored or typed over.
11. **`await requireUser()` is the first line** of every page, server action and route handler. A test checks this.
12. **Writes that touch more than one row use `db.transaction`.**
13. **Archive accounts and categories.** Never delete them.
14. **Never store or log** full account numbers, card numbers, PAN, passwords or uploaded files.
15. **Never delete or weaken an existing test** to make it pass. If a test looks wrong, stop and say so.

## Style

- Reuse `PageCover`, `PageBody`, `Ledger`, `LedgerRow`, `TextField`, `SelectField`, `Button`, `IconTile`, `QuickAction` and `EmptyState`. The look is "Lagoon Night": a calm grey-blue page, white cards with a hairline edge and a soft lift, and one glowing teal-to-indigo block at the top of each screen.
- Use the utilities in `app/globals.css` instead of writing your own: `cover-bg` for the top block, `card` for any grouped block, `glass` for anything that floats, `hero-figure` for the one big figure in a cover. Do not add other gradients or shadows.
- The tab bar is Home, Spending, Add, Bills and More. A new screen that is not under one of the first four goes on the More screen (`app/(app)/more/page.tsx`) and in `MORE_PATHS` in `components/nav.tsx`.
- Use the colour names in `app/globals.css` (`text-ink-soft`, `bg-surface`). No hex values in components, so dark mode keeps working.
- Green and red mean money in and money due. Do not use them for decoration, and never rely on colour alone.
- Tap targets are at least 44px high. Every input has a visible label.
- Plain words, sentence case. Errors say how to fix the problem.
- Ask before adding a package that the prompt does not name.

## When you finish

1. Run `npm run check`, then open the screen at 390px wide and use it.
2. Tick the prompt's row in `prompts/README.md`.
3. Report in under 10 lines: what works, how you checked it, and anything you could not do. Say plainly if something is untested.
