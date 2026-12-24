"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { saveStatement } from "@/lib/data/card-bills";
import { recordRecurring } from "@/lib/data/recurring";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { billForm } from "@/lib/domain/bill-form";
import { isDay } from "@/lib/domain/dates";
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

export async function saveBill(accountId: string, periodEnd: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(billForm, data);
  if (!form.ok) return form.state;
  try {
    await saveStatement(await getDb(), { ...form.data, accountId: z.uuid().parse(accountId), periodEnd: z.string().refine(isDay).parse(periodEnd) });
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  return {};
}
