# Backups

There are two kinds:

- **Weekly, on its own.** Every Sunday, GitHub makes an encrypted copy of your online data and keeps it for 90 days.
- **Whenever you want.** In the app, open **Settings → Backup**. "Download full backup" can be restored. "Download transactions (CSV)" opens in Excel or Google Sheets, but can't be restored. Neither file is encrypted.

## Set up the weekly backup

1. **Make the repository private.** On GitHub, open the repository's **Settings → General → Danger Zone → Change visibility**. The backup refuses to run while it is public.
2. **Make a passphrase** of at least 16 characters in your password manager and save it there. Without it, no backup can ever be opened.
3. On GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add both:

   | Name | Value |
   | --- | --- |
   | `BACKUP_DATABASE_URL` | The **direct** Neon string, the one without `-pooler` |
   | `BACKUP_PASSPHRASE` | The passphrase from step 2 |

4. Push the project, then open **Actions → Backup → Run workflow**. It should finish with a green tick.

GitHub normally emails you if a backup fails. Every few months, download one and keep it outside GitHub too.

## Restore a backup

1. **Download it.** On GitHub, open **Actions → Backup**, pick a run and download **khata-backup**. Unzip it into the project folder.
2. **Decrypt it.** This asks for your passphrase:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -in khata-backup.json.enc -out khata-backup.json
   ```

   Skip this step for a file downloaded from the app's settings.
3. **Make a new, empty database** in Neon: a new project, or a new database inside the same project. A normal Neon branch already contains your data, so it will be refused.
4. In `.env.local`, set `RESTORE_DATABASE_URL` to its direct string.
5. **Restore it:**

   ```bash
   npm run db:restore -- khata-backup.json
   ```

6. **Check it.** Set `DATABASE_URL` in `.env.local` to the new database, run `npm run dev`, and compare your balances.
7. To use it for real, set `DATABASE_URL` in Vercel to the new database's **pooled** string and redeploy. Change `BACKUP_DATABASE_URL` on GitHub too. You will need to sign in again.
8. Delete `khata-backup.json`, and blank the database lines in `.env.local`.

Try this once now. A backup you have not restored is only a hope.
