"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createAccount, getAccount, setAccountArchived, updateAccount } from "@/lib/data/accounts";
import { takeSnapshot } from "@/lib/data/net-worth";
import { fixBalance, TransactionError } from "@/lib/data/transactions";
import { deleteValuation, setValuation } from "@/lib/data/valuations";
import { getDb } from "@/lib/db";
import { isDay, today } from "@/lib/domain/dates";
import { parseRupees } from "@/lib/domain/money";
import { realBalance } from "@/lib/domain/transfer-form";
import { accountForm } from "@/lib/domain/account-form";
import { formValues, parseForm, type FormState } from "@/lib/form";

export async function saveAccount(id: string | null, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const form = parseForm(accountForm, data);
  if (!form.ok) return form.state;
  const db = await getDb();
  if (id) {
    const current = await getAccount(db, z.uuid().parse(id));
    if (!current) return { message: "This account no longer exists." };
    await updateAccount(db, current.id, form.data);
  } else {
    await createAccount(db, form.data);
  }
  revalidatePath("/", "layout");
  redirect("/accounts");
}

export async function archiveAccount(id: string, archived: boolean): Promise<void> {
  await requireUser();
  await setAccountArchived(await getDb(), z.uuid().parse(id), archived);
  revalidatePath("/", "layout");
  redirect("/accounts");
}

export async function saveRealBalance(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const db = await getDb();
  const account = await getAccount(db, z.uuid().parse(id));
  if (!account) return { message: "This account no longer exists." };
  const values = formValues(data);
  const real = realBalance(values.balance ?? "", account.kind);
  if (real === null) return { errors: { balance: "Enter an amount without a minus sign, such as 25,000" }, values };
  let changed: boolean;
  try {
    changed = await fixBalance(db, account.id, real, today());
  } catch (error) {
    if (!(error instanceof TransactionError)) throw error;
    return { message: error.message, values };
  }
  revalidatePath("/", "layout");
  return { message: changed ? "Saved. The balance now matches." : "The balance already matches." };
}

const hasValues = (kind: string) => kind === "investment" || kind === "loan";

export async function saveValue(id: string, _previous: FormState, data: FormData): Promise<FormState> {
  await requireUser();
  const db = await getDb();
  const account = await getAccount(db, z.uuid().parse(id));
  if (!account || !hasValues(account.kind)) return { message: "This account no longer exists." };
  const values = formValues(data);
  const amount = parseRupees(values.value ?? "");
  const date = values.date ?? "";
  const errors: Record<string, string> = {};
  if (amount === null || amount < 0) errors.value = "Enter an amount without a minus sign, such as 2,50,000";
  if (!isDay(date) || date > today()) errors.date = "Pick today or an earlier date.";
  if (amount === null || Object.keys(errors).length) return { errors, values };
  await setValuation(db, account.id, date, account.kind === "loan" && amount !== 0 ? -amount : amount);
  await takeSnapshot(db, today());
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function removeValue(accountId: string, id: string): Promise<void> {
  await requireUser();
  const db = await getDb();
  await deleteValuation(db, z.uuid().parse(accountId), z.uuid().parse(id));
  // Only today's record is corrected. Earlier ones stay as they were known.
  await takeSnapshot(db, today());
  revalidatePath("/", "layout");
}
