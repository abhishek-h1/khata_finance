# 09 Category rules

**Goal:** stop choosing the same category for the same merchant twice.

**Read first:** CLAUDE.md, `categoryFor` in `lib/domain/statement.ts`, `lib/data/imports.ts`, `app/(app)/import/`, and the `categoryRules` table.

## Build

1. `lib/domain/merchant.ts` with `suggestPattern(description)`. From a bank line such as `UPI-SWIGGY LIMITED-SWIGGY@YBL-HDFC0000001-701234567890-UPI`, return `swiggy limited`: drop UPI, NEFT, IMPS and POS prefixes, long numbers, IFSC codes and UPI handles. Return an empty string when nothing useful is left.
2. `lib/data/rules.ts`: list, create, update, delete, and `applyRule(db, ruleId)`, which fills the category on splits that have none and whose merchant contains the pattern. It returns the count.
3. In the import review, prefill categories with `categoryFor`. When the person picks a category for a row, offer "Always use this for swiggy limited" and fill the other matching rows on the screen that have no category yet.
4. On the transaction edit page, offer the same choice after a category change.
5. A rules page at `/categories/rules` to edit, delete and apply rules.

## Easy to get wrong

- A rule never overwrites a category a person chose.
- Patterns need at least 3 characters.
- Only offer a rule whose category matches the row: expense categories for money out, income categories for money in. A positive amount in an expense category is a refund, so leave those to the person.
- Do not send descriptions to any AI service.

## Tests to add

`suggestPattern` on five made-up lines (UPI, NEFT, card swipe, ATM, and one with only numbers); longest rule wins; applying a rule skips splits that already have a category; short patterns refused.

## Check it yourself

Import a month, make rules for your five most common merchants, then import another month. Most rows should arrive with a category.
