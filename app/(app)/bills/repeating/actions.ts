"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createRecurring, setRecurringActive, updateRecurring } from "@/lib/data/recurring";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { recurringForm } from "@/lib/domain/recurring";
import { parseForm, type FormState } from "@/lib/form";

/** `id` is null for a new item. */
export async function saveRecurring(id: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(recurringForm, data);
  if (!form.ok) return form.state;
  const db = await getDb();
  try {
    if (id) await updateRecurring(db, z.uuid().parse(id), form.data);
    else await createRecurring(db, form.data);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  redirect("/bills/repeating");
}

export async function pauseRecurring(id: string, active: boolean): Promise<void> {
  await requireUser();
  await setRecurringActive(await getDb(), z.uuid().parse(id), active);
  revalidatePath("/", "layout");
  redirect("/bills/repeating");
}
