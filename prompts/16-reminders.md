# 16 Reminders and the daily job

**Goal:** a phone notification before each bill is due, and a daily net worth snapshot.

**Read first:** CLAUDE.md, `lib/data/card-bills.ts`, `lib/data/recurring.ts`, `takeSnapshot`, the `pushSubscriptions` and `remindersSent` tables, and the PWA guide in `node_modules/next/dist/docs/`.

## Build

1. `lib/domain/reminders.ts`: a pure `dueReminders({ bills, recurring, on })` that returns `{ key, title, body, url }[]`. The key joins the item ID, its due date and the stage, such as `soon` or `today`.
2. Add `web-push`. Put `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` and `CRON_SECRET` in `.env.example` with a comment on how to make each one.
3. `public/sw.js`: show the notification and open its page when tapped. **Do not cache any pages or data.**
4. In settings: "Turn on reminders", "Send a test" and "Turn off". On an iPhone outside the installed app, explain that it must first be added to the home screen.
5. `app/api/cron/daily/route.ts`, exporting `async function GET`. Refuse with 401 unless the header is `Authorization: Bearer <CRON_SECRET>`, and refuse if the variable is unset. Then take the snapshot, send reminders not already in `remindersSent`, and remove subscriptions the push service reports as gone (404 or 410).
6. `vercel.json` with one cron, `30 2 * * *`, for that path. This is 8:00 am India time. On the free plan it can run at any point in that hour, once a day.

## Easy to get wrong

- Card bills are reminded 3 days before and on the day. Recurring items use `remindDaysBefore` and the day itself. Paid bills and recorded items get nothing.
- Record a key in `remindersSent` only after at least one device accepts it.
- If the snapshot fails, still send reminders, and the other way round.
- Notifications show on a locked screen. Say "Axis card bill due in 3 days", without the amount.
- Ask for permission only when the person taps the button.
- The security test already expects `CRON_SECRET` inside cron routes.

## Tests to add

Three days before, on the day, and paid; the same day run twice sends once; the route refuses a missing and a wrong secret; one failed device does not stop the others.

## Check it yourself

Add the four variables in Vercel and deploy. On the iPhone, open the installed app, turn on reminders and send a test with the phone locked.
