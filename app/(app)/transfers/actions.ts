"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { TransactionError } from "@/lib/data/transactions";
import { createTransfer, deleteTransfer, updateTransfer } from "@/lib/data/transfers";
import { getDb } from "@/lib/db";
import { transferForm } from "@/lib/domain/transfer-form";
import { formValues, parseForm, type FormState } from "@/lib/form";

/** `id` is null for a new transfer. */
export async function saveTransfer(id: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(transferForm, data);
  if (!form.ok) return form.state;
  const db = await getDb();
  try {
    if (id) await updateTransfer(db, z.uuid().parse(id), form.data);
    else await createTransfer(db, form.data);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  redirect("/spending");
}

export async function removeTransfer(id: string): Promise<void> {
  await requireUser();
  await deleteTransfer(await getDb(), z.uuid().parse(id));
  revalidatePath("/", "layout");
  redirect("/spending");
}
