# 01 Categories

**Goal:** see, add, rename, move and archive categories at two levels.

**Read first:** CLAUDE.md, then the accounts example files it lists. The `categories` table already exists and is seeded.

## Build

1. `lib/data/categories.ts`
   - `listCategories(db, { archived? })` returns main categories in `sortOrder`, each with `children` in `sortOrder`. Archived ones are left out by default.
   - `createCategory(db, { name, parentId, kind })`. A subcategory always takes its parent's `kind`. New ones go last.
   - `renameCategory(db, id, name)`
   - `moveCategory(db, id, parentId)` for subcategories only, and only to a parent of the same `kind`.
   - `setCategoryArchived(db, id, archived)`. Archiving a main category archives its children too. Restoring a subcategory restores its parent.
2. `app/(app)/categories/` with a list page, `new/page.tsx`, `[id]/page.tsx` and `actions.ts`. Show each main category as a `Ledger` with its subcategories as rows. Archived ones go in a `<details>` at the end.
3. `components/category-select.tsx`: a `CategorySelect` built on `SelectField`. It takes `kind` and the category list, groups subcategories with `<optgroup>`, and its first option is "Choose later" with an empty value. Later prompts reuse it.
4. Link to `/categories` from the bottom of the Accounts page.

## Easy to get wrong

- Main categories cannot be chosen for a transaction, so they are never `<option>`s.
- There are two levels only. Refuse a parent that itself has a parent.
- Two subcategories under one parent cannot share a name, ignoring capitals.

## Tests to add in `tests/unit/categories.test.ts`

Seeded list order; child inherits kind; move to another kind refused; third level refused; duplicate name refused; archiving a parent hides its children; restoring a child restores its parent.

## Check it yourself

Add "Pet care" under Household, rename it, move it to Shopping, archive it, then restore it.
