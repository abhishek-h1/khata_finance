"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getAccount } from "@/lib/data/accounts";
import { createRule } from "@/lib/data/rules";
import { createTransaction, deleteTransaction, getTransaction, TransactionError, updateTransaction } from "@/lib/data/transactions";
import { convertToTransfer } from "@/lib/data/transfers";
import { getDb } from "@/lib/db";
import { suggestPattern } from "@/lib/domain/merchant";
import { readSplits, transactionForm } from "@/lib/domain/transaction-form";
import { formValues, parseForm, type FormState } from "@/lib/form";

/** `id` is null for a new transaction. */
export async function saveTransaction(id: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(transactionForm, data);
  if (!form.ok) return form.state;
  const db = await getDb();
  const { categoryId, ...values } = form.data;
  const current = id ? await getTransaction(db, z.uuid().parse(id)) : null;
  const account = await getAccount(db, values.accountId);
  // An old transaction may stay on an account that has since been archived.
  const usable = account && account.kind !== "investment" && account.kind !== "loan" && (!account.archived || account.id === current?.accountId);
  if (!usable) return { message: "Pick a bank, card, cash or wallet account." };
  const split = readSplits(formValues(data), values.amount, categoryId);
  if (!split.ok) return { message: split.message };
  try {
    const input = { ...values, splits: split.splits };
    if (id) await updateTransaction(db, z.uuid().parse(id), input);
    else await createTransaction(db, input);
    const pattern = suggestPattern(values.merchant);
    const fits = (values.kind === "expense") === values.amount < 0;
    if (formValues(data).remember === "on" && categoryId && pattern && fits) await createRule(db, { pattern, categoryId });
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message };
  }
  revalidatePath("/", "layout");
  redirect("/spending");
}

export async function removeTransaction(id: string): Promise<void> {
  await requireUser();
  await deleteTransaction(await getDb(), z.uuid().parse(id));
  revalidatePath("/", "layout");
  redirect("/spending");
}

export async function makeTransfer(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(data);
  const account = z.uuid().safeParse(values.toAccountId);
  if (!account.success) return { errors: { toAccountId: "Pick an account" }, values };
  try {
    const category = values.categoryId ? z.uuid().parse(values.categoryId) : null;
    await convertToTransfer(await getDb(), z.uuid().parse(id), account.data, category);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values };
  }
  revalidatePath("/", "layout");
  redirect("/spending");
}
