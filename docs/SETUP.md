# Put Khata online

You do these steps yourself, because they create accounts and secret keys. Keep every key in `.env.local` or in Vercel's settings. Never paste one into a chat or commit it.

## 1. Private repository

1. Create a **private** repository on GitHub, empty, with no README.
2. In the project folder:

```bash
git init -b main
git add .
git status   # .env.local, .data and samples must NOT be listed
git commit -m "Khata foundation"
git remote add origin <your repository address>
git push -u origin main
```

## 2. Database

1. Create a free project on Neon. Pick the region closest to you.
2. Copy two connection strings into `.env.local`: the **pooled** one as `DATABASE_URL`, and the **direct** one as `DATABASE_URL_UNPOOLED`.
3. Run `npm run db:setup`. It should print "Database is ready."

To keep your real data away from development, blank out both lines again afterwards. The app then goes back to the local `.data` database.

### Copy your local data online

Only needed once, and only into a database with nothing in it yet. Stop the app, keep both Neon strings in `.env.local`, then run:

```bash
npm run db:copy
```

It copies everything except sign-ins, and leaves your local data as it was. If anything fails, nothing is copied.

## 3. Hosting

1. On Vercel, import the GitHub repository. Do not deploy yet if it lets you set variables first; otherwise the first deploy will simply fail to sign in.
2. Note the address it gives you, such as `https://khata-yourname.vercel.app`.
3. In the project's settings, set the function region close to your Neon region.

## 4. Google sign-in

1. In Google Cloud Console, create a project and set up the OAuth consent screen as **External**. Add your own address as a test user.
2. Create an OAuth client of type **Web application** with these redirect addresses:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://<your Vercel address>/api/auth/callback/google`
3. Copy the client ID and secret.

## 5. Settings in Vercel

Add these under Environment Variables for **Production**, then redeploy.

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Pooled Neon string |
| `ALLOWED_EMAIL` | Your Google address |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://<your Vercel address>` |
| `GOOGLE_CLIENT_ID` | From step 4 |
| `GOOGLE_CLIENT_SECRET` | From step 4 |

Do not add `DEV_SKIP_SIGN_IN`. The production app ignores it anyway.

## 6. Check it

- [ ] Your account signs in.
- [ ] A different Google account is refused.
- [ ] Opening `/accounts` in a private window goes to the sign-in page.
- [ ] On the iPhone, open the address in Safari, tap Share, then Add to Home Screen.

## 7. Reminders and the daily job

1. Make a pair of keys on your computer:

   ```bash
   npx web-push generate-vapid-keys
   ```

2. Add these in Vercel for **Production**, then redeploy:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | The public key |
   | `VAPID_PRIVATE_KEY` | The private key |
   | `VAPID_SUBJECT` | `mailto:` and your email, or your app's `https://` address |
   | `CRON_SECRET` | Output of `openssl rand -base64 32` |

3. On the iPhone, open Khata from the home screen, go to **Settings → Reminders**, tap **Turn on reminders**, then **Send a test**.

Vercel runs the job once a day between 8 and 9 am in India. It records your net worth and sends that day's reminders. Changing the keys later signs every device off, so turn reminders on again.

## 8. Backups

See [BACKUP.md](BACKUP.md).

## After a prompt changes the database

When a prompt adds a file to `drizzle/`, run `npm run db:setup` with the Neon strings set, **before** you push. It is safe to run more than once.
