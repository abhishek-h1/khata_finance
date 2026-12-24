import type { Metadata } from "next";
import { EmptyState, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listAccounts } from "@/lib/data/accounts";
import { listCategories } from "@/lib/data/categories";
import { uncategorised } from "@/lib/data/sort";
import { getDb } from "@/lib/db";
import { today } from "@/lib/domain/dates";
import { moveGroup, saveGroup } from "./actions";
import { SortRow } from "./sort-row";

export const metadata: Metadata = { title: "Sort categories" };

const SHOWN = 20;

export default async function SortPage() {
  await requireUser();
  const db = await getDb();
  const [{ groups, unnamed }, categories, accounts] = await Promise.all([uncategorised(db), listCategories(db), listAccounts(db, today())]);
  const entries = groups.reduce((count, group) => count + group.count, 0);

  return (
    <>
      <PageCover title="Sort categories" back="/spending">
        <p className="mt-3 text-on-cover-soft">
          {entries === 0 ? "Everything with a name has a category." : `${entries} ${entries === 1 ? "entry" : "entries"} from ${groups.length} ${groups.length === 1 ? "name" : "names"}. The most frequent come first.`}
        </p>
      </PageCover>
      <PageBody>
        {groups.length === 0 ? (
          <EmptyState title="All sorted">New entries without a category will show up here.</EmptyState>
        ) : (
          <ul className="divide-y divide-rule rounded-2xl bg-surface px-4">
            {groups.slice(0, SHOWN).map((group) => (
              <SortRow key={`${group.kind} ${group.key}`} group={group} categories={categories} save={saveGroup.bind(null, group.key, group.kind)}
                accounts={accounts.map(({ id, name, kind }) => ({ id, name, kind }))}
                move={group.kind === "expense" && group.total < 0 ? moveGroup.bind(null, group.key) : undefined}
              />
            ))}
          </ul>
        )}
        {groups.length > SHOWN && <p className="px-4 text-ink-soft">{groups.length - SHOWN} more names appear as you save these.</p>}
        {unnamed > 0 && (
          <p className="px-4 text-ink-soft">
            {unnamed} {unnamed === 1 ? "entry has" : "entries have"} no name. Open them from Spending to pick a category.
          </p>
        )}
      </PageBody>
    </>
  );
}
