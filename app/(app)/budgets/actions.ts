"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { removeBudget, setBudget } from "@/lib/data/budgets";
import { getSettings } from "@/lib/data/settings";
import { TransactionError } from "@/lib/data/transactions";
import { getDb, type Db } from "@/lib/db";
import { monthOf, periodFor, today } from "@/lib/domain/dates";
import { parseRupees } from "@/lib/domain/money";
import { formValues, type FormState } from "@/lib/form";

/** A change always starts with the period running now. */
const thisMonth = async (db: Db) => monthOf(periodFor(today(), (await getSettings(db)).monthStartDay).start);

export async function saveBudget(categoryId: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const values = formValues(data);
  const amount = parseRupees(values.amount ?? "");
  if (amount === null || amount <= 0) return { errors: { amount: "Enter an amount above zero, such as 8,000" }, values };
  const db = await getDb();
  try {
    await setBudget(db, z.uuid().parse(categoryId), await thisMonth(db), amount);
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values };
  }
  revalidatePath("/", "layout");
  redirect("/budgets");
}

export async function stopBudget(categoryId: string): Promise<void> {
  await requireUser();
  const db = await getDb();
  await removeBudget(db, z.uuid().parse(categoryId), await thisMonth(db));
  revalidatePath("/", "layout");
  redirect("/budgets");
}
