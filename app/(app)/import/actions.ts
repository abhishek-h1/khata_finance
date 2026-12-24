"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getLayout, saveLayout } from "@/lib/data/import-layouts";
import { previewImport, saveImport, undoImport, type ImportCounts, type PreviewRow } from "@/lib/data/imports";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { importRequest, importRows } from "@/lib/domain/import-form";
import type { StatementRow } from "@/lib/domain/statement";
import type { FormState } from "@/lib/form";
import type { Mapping } from "@/lib/import/layout";

const column = z.number().int().min(0).max(100);
const mappingSchema = z.object({
  date: column,
  description: column,
  reference: column.optional(),
  debit: column.optional(),
  credit: column.optional(),
  amount: column.optional(),
  type: column.optional(),
  balance: column.optional(),
  flip: z.boolean().optional(),
});
const key = z.object({ accountId: z.uuid(), signature: z.string().max(2000) });

export async function loadColumns(accountId: string, signature: string): Promise<Mapping | null> {
  await requireUser();
  const input = key.parse({ accountId, signature });
  return getLayout(await getDb(), input.accountId, input.signature);
}

/** Only column headings and numbers reach the server, never the rows of the file. */
export async function rememberColumns(accountId: string, signature: string, mapping: Mapping): Promise<void> {
  await requireUser();
  const input = key.parse({ accountId, signature });
  await saveLayout(await getDb(), input.accountId, input.signature, mappingSchema.parse(mapping));
}

export async function reviewRows(accountId: string, rows: StatementRow[]): Promise<PreviewRow[]> {
  await requireUser();
  return previewImport(await getDb(), z.uuid().parse(accountId), importRows.parse(rows));
}

/** Only the parsed rows arrive here, never the file. */
export async function saveRows(request: z.input<typeof importRequest>): Promise<{ counts?: ImportCounts; message?: string }> {
  await requireUser();
  const input = importRequest.safeParse(request);
  if (!input.success) return { message: "Some rows could not be read. A statement can have at most 2,000 rows." };
  try {
    const counts = await saveImport(await getDb(), input.data);
    revalidatePath("/", "layout");
    return { counts };
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
}

export async function undoBatch(batchId: string, _previous: FormState & { edited?: boolean }, data: FormData): Promise<FormState & { edited?: boolean }> {
  await requireUser();
  try {
    const result = await undoImport(await getDb(), z.uuid().parse(batchId), data.get("force") === "yes");
    if (result === "edited") return { edited: true, message: "Some of these rows were changed after the import. Undoing loses those changes." };
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  return {};
}
