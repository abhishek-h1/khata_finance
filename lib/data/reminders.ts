import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { pushSubscriptions, remindersSent } from "@/lib/db/schema";
import { addDays, type Day } from "@/lib/domain/dates";
import { dueReminders, type Reminder } from "@/lib/domain/reminders";
import { listBills } from "./card-bills";
import { upcoming } from "./recurring";

export type Device = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Message = Pick<Reminder, "title" | "body" | "url">;
/** Delivers one message. "gone" means the device has signed off for good. */
export type Send = (device: Device, message: Message) => Promise<"sent" | "gone" | "failed">;

export async function saveDevice(db: Db, { endpoint, keys }: Device): Promise<void> {
  await db.insert(pushSubscriptions).values({ endpoint, keys }).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { keys } });
}

export async function removeDevice(db: Db, endpoint: string): Promise<void> {
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
}

export async function getDevice(db: Db, endpoint: string): Promise<Device | null> {
  const [row] = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
  return row ? { endpoint: row.endpoint, keys: row.keys as Device["keys"] } : null;
}

/** Sends what is due and has not gone out yet. A reminder counts as sent once any device accepts it. */
export async function sendReminders(db: Db, on: Day, send: Send): Promise<{ sent: number; failed: number }> {
  let devices = (await db.select().from(pushSubscriptions)).map((row) => ({ endpoint: row.endpoint, keys: row.keys as Device["keys"] }));
  if (!devices.length) return { sent: 0, failed: 0 };

  const [cards, repeating] = await Promise.all([listBills(db, on), upcoming(db, on, addDays(on, 30))]);
  const due = dueReminders({
    bills: cards.flatMap(({ account, bills }) => bills.map((bill) => ({ id: bill.id, name: account.name, dueDate: bill.dueDate, paid: bill.left === 0 }))),
    recurring: repeating.map(({ item, dueDate, recorded }) => ({ id: item.id, name: item.name, dueDate, recorded, remindDaysBefore: item.remindDaysBefore })),
    on,
  });
  if (!due.length) return { sent: 0, failed: 0 };
  const already = new Set((await db.select().from(remindersSent).where(inArray(remindersSent.key, due.map((one) => one.key)))).map((row) => row.key));

  const result = { sent: 0, failed: 0 };
  for (const { key, ...message } of due.filter((one) => !already.has(one.key))) {
    const answers = await Promise.all(devices.map(async (device) => ({ device, answer: await send(device, message).catch(() => "failed" as const) })));
    for (const { device } of answers.filter((one) => one.answer === "gone")) await removeDevice(db, device.endpoint);
    devices = devices.filter((device) => !answers.some((one) => one.device === device && one.answer === "gone"));
    if (answers.some((one) => one.answer === "sent")) {
      await db.insert(remindersSent).values({ key }).onConflictDoNothing();
      result.sent += 1;
    } else result.failed += 1;
  }
  return result;
}
