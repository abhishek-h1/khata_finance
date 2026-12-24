import type { Metadata } from "next";
import { Button, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { toRupeeInput } from "@/lib/domain/money";
import { signOut, updateSettings } from "./actions";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireUser();
  const { monthStartDay, safetyAmount } = await getSettings(await getDb());
  return (
    <>
      <PageCover title="Settings" back="/" />
      <PageBody>
        <SettingsForm action={updateSettings} monthStartDay={String(monthStartDay)} safetyAmount={safetyAmount ? toRupeeInput(safetyAmount) : ""} />
        <Ledger title="Manage">
          <LedgerRow href="/categories" title="Categories" />
          <LedgerRow href="/categories/rules" title="Category rules" />
          <LedgerRow href="/import/history" title="Import history" />
        </Ledger>
        <form action={signOut}>
          <Button type="submit" look="danger">Sign out</Button>
        </form>
      </PageBody>
    </>
  );
}
