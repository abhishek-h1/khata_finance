"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { saveStatement } from "@/lib/data/card-bills";
import { linkRecurring, recordRecurring } from "@/lib/data/recurring";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { billForm } from "@/lib/domain/bill-form";
import { isDay, today } from "@/lib/domain/dates";
import { recordForm } from "@/lib/domain/recurring";
import { formValues, parseForm, type FormState } from "@/lib/form";

export async function recordPayment(itemId: string, dueDate: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(recordForm, data);
  if (!form.ok) return form.state;
  try {
    await recordRecurring(await getDb(), z.uuid().parse(itemId), z.string().refine(isDay).parse(dueDate), form.data);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  return {};
}

/** Marks an entry that is already there as the payment, so nothing is added twice. */
export async function linkPayment(itemId: string, dueDate: string, transactionId: string): Promise<FormState> {
  await requireUser();
  try {
    await linkRecurring(await getDb(), z.uuid().parse(itemId), z.string().refine(isDay).parse(dueDate), z.uuid().parse(transactionId));
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function saveBill(accountId: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(billForm, data);
  if (!form.ok) return form.state;
  const { billDate, ...bill } = form.data;
  if (billDate > today()) return { errors: { billDate: "Pick today or an earlier date" }, values: formValues(data) };
  try {
    await saveStatement(await getDb(), { ...bill, accountId: z.uuid().parse(accountId), periodEnd: billDate });
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  return {};
}
