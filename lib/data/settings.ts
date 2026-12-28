import { eq } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { settings } from "@/lib/db/schema";

/** The one settings row. */
export const getSettings = cache(async (db: Db): Promise<typeof settings.$inferSelect> => {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return row ?? { id: 1, monthStartDay: 1, safetyAmount: 0 };
});

export async function saveSettings(db: Db, values: { monthStartDay: number; safetyAmount: number }): Promise<void> {
  await db.insert(settings).values({ id: 1, ...values }).onConflictDoUpdate({ target: settings.id, set: values });
}
