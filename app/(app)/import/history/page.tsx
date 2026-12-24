import type { Metadata } from "next";
import { ButtonLink, EmptyState, Ledger, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listImports } from "@/lib/data/imports";
import { getDb } from "@/lib/db";
import { formatDay, today } from "@/lib/domain/dates";
import { undoBatch } from "../actions";
import { UndoForm } from "./undo-form";

export const metadata: Metadata = { title: "Import history" };

export default async function ImportHistoryPage() {
  await requireUser();
  const batches = await listImports(await getDb());
  return (
    <>
      <PageCover title="Import history" />
      <PageBody>
        {batches.length === 0 ? (
          <EmptyState title="Nothing imported yet" action={<ButtonLink href="/import">Import a statement</ButtonLink>}>
            Saved statements are listed here, and each can be undone.
          </EmptyState>
        ) : (
          <Ledger title="Imports">
            {batches.map((batch) => (
              <li key={batch.id} className="py-2">
                <p className="break-words">{batch.fileName}</p>
                <p className="text-[0.9375rem] text-ink-soft">
                  {batch.accountName}, {formatDay(today(batch.createdAt))}. {batch.addedCount} added, {batch.matchedCount} updated.
                  {batch.undoneAt && " Undone."}
                </p>
                {!batch.undoneAt && <UndoForm action={undoBatch.bind(null, batch.id)} />}
              </li>
            ))}
          </Ledger>
        )}
        <ButtonLink look="plain" href="/import" className="justify-self-start">Back to import</ButtonLink>
      </PageBody>
    </>
  );
}
