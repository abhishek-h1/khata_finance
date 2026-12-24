import type { Metadata } from "next";
import { PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/domain/dates";
import { AccountForm } from "../account-form";
import { saveAccount } from "../actions";

export const metadata: Metadata = { title: "Add account" };

export default async function NewAccountPage() {
  await requireUser();
  return (
    <>
      <PageCover title="Add account" />
      <PageBody>
        <AccountForm action={saveAccount.bind(null, null)} initial={{ kind: "bank", openingDate: today() }} />
      </PageBody>
    </>
  );
}
