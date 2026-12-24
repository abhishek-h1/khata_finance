import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { importLayouts } from "@/lib/db/schema";
import type { Mapping } from "@/lib/import/layout";

export async function getLayout(db: Db, accountId: string, signature: string): Promise<Mapping | null> {
  const [row] = await db
    .select()
    .from(importLayouts)
    .where(and(eq(importLayouts.accountId, accountId), eq(importLayouts.signature, signature)));
  return (row?.mapping as Mapping) ?? null;
}

export async function saveLayout(db: Db, accountId: string, signature: string, mapping: Mapping): Promise<void> {
  await db
    .insert(importLayouts)
    .values({ accountId, signature, mapping })
    .onConflictDoUpdate({ target: [importLayouts.accountId, importLayouts.signature], set: { mapping } });
}
