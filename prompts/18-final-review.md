# 18 Final review

**Goal:** find what the earlier sessions got wrong before relying on the app. Use the strongest model available.

**Read first:** CLAUDE.md and every file in `lib/`. Then every `actions.ts` and `route.ts`.

## Part 1: find problems, change nothing

Report a list, most serious first, each with the file, what goes wrong and an example with numbers. Check at least:

1. **Money.** Any decimal arithmetic, wrong sign, or total that includes transfers. Is anything counted twice in the forecast, safe to spend or budgets?
2. **One month by hand.** Seed a month with salary, rent, a card purchase, a refund, a split, a card payment, a SIP and a one-time laptop. Work out every balance, category total, bill, net worth and safe-to-spend figure on paper first, then compare with the app.
3. **Dates.** Month start days 1, 28 and 31. A swipe on the billing day. The last day of February. A day near midnight in India while the server runs in UTC.
4. **Imports.** The same file twice, two overlapping files, undo after an edit, and a row that matches two manual entries.
5. **Security.** Every page, action and route without a session. IDs that do not exist. Anything private in logs, URLs, notifications or the service worker cache. Does the file or its password ever leave the browser?
6. **Phone use.** Every screen at 390px and with larger text, in light and dark, with a keyboard only.
7. **Speed.** Load 5 years of made-up data, about 10,000 transactions. `listAccounts` adds up every transaction in code; if Home takes over a second, move that sum into SQL and keep the tests passing.

## Part 2: fix

After I have seen the list, fix the items I choose, one at a time. Each fix starts with a test that fails without it.

## Done when

`npm run check` and `npm run build` pass, the hand-worked month matches to the paisa, and that month is saved as a test.
