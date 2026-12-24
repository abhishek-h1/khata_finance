# 17 Export, backup and restore

**Goal:** never lose the data, and prove that a backup really restores.

**Read first:** CLAUDE.md, `lib/db/schema.ts`, `scripts/setup-db.ts`, `docs/SETUP.md`.

## Build

1. `lib/data/export.ts`
   - `exportAll(db)`: every table except the Better Auth ones and `pushSubscriptions`, as JSON with a format version.
   - `importAll(db, backup)`: works only on a database with no accounts. Insert in an order that satisfies the links between tables, in one database transaction.
   - `transactionsCsv(db)`: one line per split with date, account, merchant, main category, subcategory, amount in rupees, kind and note.
2. In settings: "Download transactions (CSV)" and "Download full backup". Serve them from route handlers with `Cache-Control: no-store`.
3. `scripts/restore.ts`: takes a backup file and loads it into the database named in `RESTORE_DATABASE_URL`. It refuses if that equals `DATABASE_URL`, and never runs against a database that has accounts.
4. `.github/workflows/backup.yml`: weekly and on demand. It runs an export script, encrypts the file with `openssl enc -aes-256-cbc -pbkdf2` and a `BACKUP_PASSPHRASE` secret, and uploads only the encrypted file as an artifact kept for 90 days.
5. `docs/BACKUP.md`: how to set the two repository secrets, and how to download, decrypt and restore, step by step.

## Easy to get wrong

- Start any CSV text beginning with `=`, `+`, `-` or `@` with an apostrophe, so a spreadsheet does not run it. Amount columns stay as numbers.
- New tables added later must not be forgotten: add a test that every table in the schema is either exported or on a named exclusion list.
- Never print rows or connection strings in the workflow log.
- Pin workflow actions to a version, and give the workflow read-only permissions.
- The unencrypted file is deleted even when a later step fails.

## Tests to add

Export, restore into a second `testDb()` and compare every table; balances and net worth are identical afterwards; restoring into a database with accounts is refused. The starter categories exist in a new database, so decide how restore replaces them and test it.

## Check it yourself

Run the backup from GitHub's Actions page, download it, decrypt it and restore it into a new, empty Neon branch. Open the app against that branch. A backup you have not restored is only a hope.
