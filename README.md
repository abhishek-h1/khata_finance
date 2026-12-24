# Khata

A personal budgeting app: accounts, spending, card bills, a 12-month forecast and net worth. "Khata" is a working name; change it in `app/layout.tsx`, `app/manifest.ts`, `app/sign-in/page.tsx` and `app/(app)/page.tsx`.

## Try it now

Needs Node 22 or newer. No accounts or keys are needed for this.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Data is kept in a local `.data` folder.

## What to do next

1. Put it online: follow [docs/SETUP.md](docs/SETUP.md).
2. Build the rest: work through [prompts/README.md](prompts/README.md) in order.

## What already works

- Accounts: add, edit, archive, balances, net worth total
- Google sign-in limited to one email address
- The full database design, with 11 main categories and their subcategories
- Tested money rules in `lib/domain`: card billing cycles, forecast, statement matching, net worth
- Installable on a phone, with light and dark modes
