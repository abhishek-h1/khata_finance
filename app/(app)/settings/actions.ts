"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth, requireUser } from "@/lib/auth";
import { getDevice, removeDevice, saveDevice } from "@/lib/data/reminders";
import { saveSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { settingsForm } from "@/lib/domain/settings-form";
import { formValues, parseForm, type FormState } from "@/lib/form";
import { pushSender } from "@/lib/push";

const address = z.url({ protocol: /^https$/ }).max(2000);
const deviceSchema = z.object({ endpoint: address, keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }) });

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

export async function turnOnReminders(device: z.input<typeof deviceSchema>): Promise<void> {
  await requireUser();
  await saveDevice(await getDb(), deviceSchema.parse(device));
}

export async function turnOffReminders(endpoint: string): Promise<void> {
  await requireUser();
  await removeDevice(await getDb(), address.parse(endpoint));
}

/** Goes only to the device that asked. */
export async function sendTest(endpoint: string): Promise<string> {
  await requireUser();
  const send = pushSender();
  if (!send) return "Reminders are not set up yet. The steps are in docs/SETUP.md.";
  const db = await getDb();
  const known = address.safeParse(endpoint);
  const device = known.success ? await getDevice(db, known.data) : null;
  const answer = device ? await send(device, { title: "Reminders are working", body: "Bills will show up like this.", url: "/bills" }) : "gone";
  if (answer === "sent") return "Sent. It should arrive in a few seconds.";
  if (answer === "failed") return "The test was not accepted. Try again in a minute.";
  if (known.success) await removeDevice(db, known.data);
  return "This device is no longer signed up. Turn reminders off, then on again.";
}
