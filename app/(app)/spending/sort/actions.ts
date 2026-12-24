"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { categoriseGroup, transferGroup } from "@/lib/data/sort";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { formValues, type FormState } from "@/lib/form";

const sortForm = z.object({ categoryId: z.uuid(), remember: z.string().optional() });

export async function saveGroup(key: string, kind: "expense" | "income", _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = sortForm.safeParse(formValues(data));
  if (!form.success) return { errors: { categoryId: "Pick a category" } };
  try {
    await categoriseGroup(await getDb(), {
      key: z.string().min(1).parse(key),
      kind: z.enum(["expense", "income"]).parse(kind),
      categoryId: form.data.categoryId,
      remember: form.data.remember === "1",
    });
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function moveGroup(key: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(data);
  const account = z.uuid().safeParse(values.toAccountId);
  if (!account.success) return { errors: { toAccountId: "Pick an account" }, values };
  try {
    const categoryId = values.categoryId ? z.uuid().parse(values.categoryId) : null;
    await transferGroup(await getDb(), { key: z.string().min(1).parse(key), toAccountId: account.data, categoryId });
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values };
  }
  revalidatePath("/", "layout");
  return {};
}
