import { Download } from "lucide-react";
import type { Metadata } from "next";
import { Button, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { toRupeeInput } from "@/lib/domain/money";
import { signOut, updateSettings } from "./actions";
import { Reminders } from "./reminders";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

const fileLink = "-mx-4 flex min-h-14 items-center justify-between gap-3 px-4 py-3 font-semibold hover:bg-shade active:bg-shade focus-visible:-outline-offset-2";

export default async function SettingsPage() {
  await requireUser();
  const { monthStartDay, safetyAmount } = await getSettings(await getDb());
  return (
    <>
      <PageCover title="Settings" back="/" />
      <PageBody>
        <SettingsForm action={updateSettings} monthStartDay={String(monthStartDay)} safetyAmount={safetyAmount ? toRupeeInput(safetyAmount) : ""} />
        <Reminders publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
        <Ledger title="Manage">
          <LedgerRow href="/categories" title="Categories" />
          <LedgerRow href="/categories/rules" title="Category rules" />
          <LedgerRow href="/import/history" title="Import history" />
        </Ledger>
        <Ledger title="Backup">
          {/* Plain links: these are files, so they must not be fetched ahead like a page. */}
          <li><a href="/api/export/backup" download className={fileLink}>Download full backup<Download aria-hidden size={18} /></a></li>
          <li><a href="/api/export/transactions" download className={fileLink}>Download transactions (CSV)<Download aria-hidden size={18} /></a></li>
        </Ledger>
        <p className="-mt-4 px-1 text-[0.9375rem] text-ink-soft">These files are not locked. Keep them somewhere only you can open.</p>
        <form action={signOut}>
          <Button type="submit" look="danger">Sign out</Button>
        </form>
      </PageBody>
    </>
  );
}
