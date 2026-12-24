"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { addChange, copyScenario, createScenario, deleteChange, deleteScenario, listScenarios, renameScenario, setScenarioEnabled, updateChange } from "@/lib/data/scenarios";
import { getDb } from "@/lib/db";
import { addMonths, monthOf, today } from "@/lib/domain/dates";
import { changeForm, monthsFrom, scenarioName } from "@/lib/domain/scenario";
import { parseForm, type FormState } from "@/lib/form";

const uuid = (value: string) => z.uuid().parse(value);
const refresh = () => revalidatePath("/forecast", "layout");

export async function addScenario(_previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(scenarioName, data);
  if (!form.ok) return form.state;
  const id = await createScenario(await getDb(), form.data.name);
  refresh();
  redirect(`/forecast/scenarios/${id}`);
}

export async function saveScenarioName(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(scenarioName, data);
  if (!form.ok) return form.state;
  await renameScenario(await getDb(), uuid(id), form.data.name);
  refresh();
  return { message: "Saved." };
}

export async function switchScenario(id: string, enabled: boolean): Promise<void> {
  await requireUser();
  await setScenarioEnabled(await getDb(), uuid(id), z.boolean().parse(enabled));
  refresh();
}

export async function duplicateScenario(id: string): Promise<void> {
  await requireUser();
  const copy = await copyScenario(await getDb(), uuid(id));
  refresh();
  redirect(`/forecast/scenarios/${copy}`);
}

export async function removeScenario(id: string): Promise<void> {
  await requireUser();
  await deleteScenario(await getDb(), uuid(id));
  refresh();
  redirect("/forecast");
}

export async function saveChange(scenarioId: string, changeId: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const db = await getDb();
  const scenario = (await listScenarios(db)).find((one) => one.id === scenarioId);
  const existing = scenario?.changes.find((change) => change.id === changeId);
  if (!scenario || (changeId && !existing)) return { message: "This no longer exists." };
  // A change that has already begun may keep its start month.
  const starts = [...monthsFrom(addMonths(monthOf(today()), 1), 12), ...(existing ? [existing.startMonth] : [])];
  const form = parseForm(changeForm(starts), data);
  if (!form.ok) return form.state;
  if (existing) await updateChange(db, existing.id, form.data);
  else await addChange(db, scenario.id, form.data);
  refresh();
  redirect(`/forecast/scenarios/${scenario.id}`);
}

export async function removeChange(scenarioId: string, changeId: string): Promise<void> {
  await requireUser();
  await deleteChange(await getDb(), uuid(changeId));
  refresh();
  redirect(`/forecast/scenarios/${uuid(scenarioId)}`);
}
