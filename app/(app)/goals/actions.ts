"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { addToGoal, createGoal, setGoalArchived } from "@/lib/data/goals";
import { TransactionError } from "@/lib/data/transactions";
import { getDb } from "@/lib/db";
import { monthOf, today } from "@/lib/domain/dates";
import { goalEntryForm, goalForm } from "@/lib/domain/goal";
import { formValues, parseForm, type FormState } from "@/lib/form";

export async function saveGoal(_previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(goalForm, data);
  if (!form.ok) return form.state;
  if (form.data.targetMonth && form.data.targetMonth < monthOf(today())) {
    return { errors: { targetMonth: "Pick this month or a later one" }, values: formValues(data) };
  }
  await createGoal(await getDb(), form.data);
  revalidatePath("/", "layout");
  return { message: "Goal added." };
}

export async function saveGoalEntry(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(goalEntryForm, data);
  if (!form.ok) return form.state;
  const { amount, direction } = form.data;
  try {
    await addToGoal(await getDb(), z.uuid().parse(id), direction === "add" ? amount : -amount, today());
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function archiveGoal(id: string, archived: boolean): Promise<void> {
  await requireUser();
  await setGoalArchived(await getDb(), z.uuid().parse(id), archived);
  revalidatePath("/", "layout");
}
