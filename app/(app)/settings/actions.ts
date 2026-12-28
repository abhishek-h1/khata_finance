"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, requireUser } from "@/lib/auth";
import { saveSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { settingsForm } from "@/lib/domain/settings-form";
import { formValues, parseForm, type FormState } from "@/lib/form";

export async function updateSettings(_previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(settingsForm, data);
  if (!form.ok) return form.state;
  await saveSettings(await getDb(), form.data);
  revalidatePath("/", "layout");
  return { message: "Saved.", values: formValues(data) };
}

export async function signOut(): Promise<void> {
  await requireUser();
  await (await getAuth()).api.signOut({ headers: await headers() });
  // Drops the recent tabs this browser still holds.
  revalidatePath("/", "layout");
  redirect("/sign-in");
}
