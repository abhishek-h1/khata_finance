import { createHash, timingSafeEqual } from "node:crypto";
import { takeSnapshot } from "@/lib/data/net-worth";
import { sendReminders } from "@/lib/data/reminders";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { pushSender } from "@/lib/push";

const hash = (value: string) => createHash("sha256").update(value).digest();

/** Runs once a day from vercel.json. The two jobs do not depend on each other. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) {
    return new Response("Not allowed", { status: 401 });
  }
  const day = today();
  const send = pushSender();
  const [snapshot, reminders] = await Promise.allSettled([
    getDb().then((db) => takeSnapshot(db, day)),
    send ? getDb().then((db) => sendReminders(db, day, send)) : Promise.resolve("off" as const),
  ]);
  // Names only: database errors can contain rows.
  if (snapshot.status === "rejected") console.error("The daily net worth record failed");
  if (reminders.status === "rejected") console.error("The daily reminders failed");
  const ok = snapshot.status === "fulfilled" && reminders.status === "fulfilled";
  return Response.json(
    { snapshot: snapshot.status === "fulfilled", reminders: reminders.status === "fulfilled" ? reminders.value : "failed" },
    { status: ok ? 200 : 500, headers: { "Cache-Control": "no-store" } },
  );
}
