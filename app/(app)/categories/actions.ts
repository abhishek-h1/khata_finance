"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { CategoryError, createCategory, setCategoryArchived, updateCategory } from "@/lib/data/categories";
import { getDb } from "@/lib/db";
import { categoryForm } from "@/lib/domain/category-form";
import { formValues, parseForm, type FormState } from "@/lib/form";

export async function saveCategory(id: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(categoryForm, data);
  if (!form.ok) return form.state;
  const db = await getDb();
  const { name, parentId, kind } = form.data;
  try {
    if (id) await updateCategory(db, z.uuid().parse(id), { name, parentId });
    else await createCategory(db, { name, parentId, kind });
  } catch (error) {
    if (!(error instanceof CategoryError)) throw error;
    return { message: error.message, values: formValues(data) };
  }
  revalidatePath("/", "layout");
  redirect("/categories");
}

export async function archiveCategory(id: string, archived: boolean): Promise<void> {
  await requireUser();
  await setCategoryArchived(await getDb(), z.uuid().parse(id), archived);
  revalidatePath("/", "layout");
  redirect("/categories");
}
