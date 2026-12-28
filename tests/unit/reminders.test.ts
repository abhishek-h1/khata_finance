import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createAccount } from "@/lib/data/accounts";
import { saveStatement } from "@/lib/data/card-bills";
import { createRecurring } from "@/lib/data/recurring";
import { saveDevice, sendReminders, type Message, type Send } from "@/lib/data/reminders";
import { createTransfer } from "@/lib/data/transfers";
import { netWorthSnapshots, pushSubscriptions, remindersSent } from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { dueReminders } from "@/lib/domain/reminders";
import { testDb } from "../db";

const bill = { id: "b", name: "Axis card", dueDate: "2027-03-05", paid: false };
const rent = { id: "r", name: "Rent", dueDate: "2027-03-05", recorded: false, remindDaysBefore: 1 };
const titles = (on: string, change: { paid?: boolean; recorded?: boolean } = {}) =>
  dueReminders({ bills: [{ ...bill, paid: change.paid ?? false }], recurring: [{ ...rent, recorded: change.recorded ?? false }], on }).map((one) => one.title);

it("mentions a bill three days before and on the day, and an item on its own days", () => {
  expect(titles("2027-03-01")).toEqual([]);
  expect(titles("2027-03-02")).toEqual(["Axis card bill due in 3 days"]);
  expect(titles("2027-03-04")).toEqual(["Axis card bill due tomorrow", "Rent due tomorrow"]);
  expect(titles("2027-03-05")).toEqual(["Axis card bill due today", "Rent due today"]);
  expect(titles("2027-03-06")).toEqual([]);
  expect(titles("2027-03-05", { paid: true, recorded: true })).toEqual([]);
});

describe("sending", () => {
  let db: Db;
  let bank: string;
  let card: string;
  const device = (name: string) => ({ endpoint: `https://push.example/${name}`, keys: { p256dh: "p", auth: "a" } });
  const seen: Message[] = [];
  const works: Send = async (_device, message) => { seen.push(message); return "sent"; };

  beforeEach(async () => {
    seen.length = 0;
    db = await testDb();
    bank = await createAccount(db, { name: "Bank", kind: "bank", openingBalance: 9000000, openingDate: "2027-01-01" });
    card = await createAccount(db, { name: "Axis card", kind: "card", openingBalance: 0, openingDate: "2027-01-01", billingDay: 15, dueDay: 5 });
    await saveStatement(db, { accountId: card, periodEnd: "2027-02-15", totalDue: 123400, minimumDue: 0, dueDate: "2027-03-05" });
    await saveDevice(db, device("one"));
  });

  it("sends once a day's reminder, never with an amount, and stops when paid", async () => {
    expect(await sendReminders(db, "2027-03-02", works)).toEqual({ sent: 1, failed: 0 });
    expect(await sendReminders(db, "2027-03-02", works)).toEqual({ sent: 0, failed: 0 });
    expect(await sendReminders(db, "2027-03-03", works)).toEqual({ sent: 0, failed: 0 });
    expect(JSON.stringify(seen)).not.toMatch(/1,?234|₹/);
    await createTransfer(db, { fromAccountId: bank, toAccountId: card, amount: 123400, date: "2027-03-04", note: "" });
    expect(await sendReminders(db, "2027-03-05", works)).toEqual({ sent: 0, failed: 0 });
  });

  it("keeps going past a broken device, and forgets one that has gone", async () => {
    await saveDevice(db, device("broken"));
    await saveDevice(db, device("gone"));
    const mixed: Send = async ({ endpoint }) => {
      if (endpoint.endsWith("broken")) throw new Error("no answer");
      return endpoint.endsWith("gone") ? "gone" : "sent";
    };
    expect(await sendReminders(db, "2027-03-05", mixed)).toEqual({ sent: 1, failed: 0 });
    expect((await db.select().from(pushSubscriptions)).map((row) => row.endpoint).sort()).toEqual([device("broken").endpoint, device("one").endpoint]);
  });

  it("tries again next time when no device accepts it", async () => {
    expect(await sendReminders(db, "2027-03-05", async () => "failed")).toEqual({ sent: 0, failed: 1 });
    expect(await db.select().from(remindersSent)).toEqual([]);
    expect(await sendReminders(db, "2027-03-05", works)).toEqual({ sent: 1, failed: 0 });
  });

  it("reminds about a repeating payment", async () => {
    await createRecurring(db, { name: "Rent", kind: "expense", amount: -2500000, accountId: bank, startDate: "2027-01-10", remindDaysBefore: 2 });
    await sendReminders(db, "2027-03-08", works);
    expect(seen.map((one) => one.title)).toEqual(["Rent due in 2 days"]);
  });
});

describe("the daily job", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.doUnmock("@/lib/db"); vi.doUnmock("@/lib/push"); vi.doUnmock("@/lib/data/reminders"); vi.resetModules(); });
  const call = async (authorization?: string) => {
    const { GET } = await import("@/app/api/cron/daily/route");
    return GET(new Request("https://khata.test/api/cron/daily", { headers: authorization ? { authorization } : {} }));
  };

  it("refuses without the right secret, and when none is set", async () => {
    vi.stubEnv("CRON_SECRET", "right");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
  });

  it("still records net worth when reminders fail", async () => {
    vi.stubEnv("CRON_SECRET", "right");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const db = await testDb();
    vi.doMock("@/lib/db", () => ({ getDb: async () => db }));
    vi.doMock("@/lib/push", () => ({ pushSender: () => async () => "sent" }));
    vi.doMock("@/lib/data/reminders", () => ({ sendReminders: async () => { throw new Error("private"); } }));
    const response = await call("Bearer right");
    expect([response.status, await response.json()]).toEqual([500, { snapshot: true, reminders: "failed" }]);
    expect(await db.select().from(netWorthSnapshots)).toHaveLength(1);
  });
});
