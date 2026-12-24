"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { applyRule, createRule, deleteRule, updateRule } from "@/lib/data/rules";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { formValues, type FormState } from "@/lib/form";

const ruleForm = z.object({ pattern: z.string(), categoryId: z.uuid() });

/** Used by the "Always use this for …" offer. */
export async function rememberRule(pattern: string, categoryId: string): Promise<{ message?: string }> {
  await requireUser();
  try {
    await createRule(await getDb(), ruleForm.parse({ pattern, categoryId }));
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function saveRule(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = ruleForm.safeParse(formValues(data));
  if (!form.success) return { message: "Pick a category.", values: formValues(data) };
  try {
    await updateRule(await getDb(), z.uuid().parse(id), form.data);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function runRule(id: string): Promise<FormState> {
  await requireUser();
  let count: number;
  try {
    count = await applyRule(await getDb(), z.uuid().parse(id));
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  return { message: count === 0 ? "Nothing needed this category." : `Filled ${count} ${count === 1 ? "entry" : "entries"}.` };
}

export async function removeRule(id: string): Promise<void> {
  await requireUser();
  await deleteRule(await getDb(), z.uuid().parse(id));
  revalidatePath("/", "layout");
}
