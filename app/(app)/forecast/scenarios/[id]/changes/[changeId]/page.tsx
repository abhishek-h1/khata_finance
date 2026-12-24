import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listCategories } from "@/lib/data/categories";
import { listScenarios } from "@/lib/data/scenarios";
import { getDb } from "@/lib/db";
import { addMonths, monthOf, today } from "@/lib/domain/dates";
import { toRupeeInput } from "@/lib/domain/money";
import { directionOf, monthsFrom } from "@/lib/domain/scenario";
import { removeChange, saveChange } from "../../../actions";
import { ChangeForm } from "../../../change-form";

export const metadata: Metadata = { title: "Change" };

export default async function ChangePage({ params }: { params: Promise<{ id: string; changeId: string }> }) {
  await requireUser();
  const { id, changeId } = await params;
  const db = await getDb();
  const [all, categories] = await Promise.all([listScenarios(db), listCategories(db)]);
  const scenario = all.find((one) => one.id === id);
  const change = scenario?.changes.find((one) => one.id === changeId);
  if (!scenario || (changeId !== "new" && !change)) notFound();

  const first = addMonths(monthOf(today()), 1);
  const next = monthsFrom(first, 12);
  const starts = change && !next.includes(change.startMonth) ? [change.startMonth, ...next] : next;
  const later = monthsFrom(first, 60);
  const ends = change?.endMonth && !later.includes(change.endMonth) ? [change.endMonth, ...later] : later;
  const kind = categories.find((main) => main.children.some((child) => child.id === change?.categoryId))?.kind;

  return (
    <>
      <PageCover title={change ? change.name : "Add a change"} />
      <PageBody>
        <ChangeForm
          action={saveChange.bind(null, id, change?.id ?? null)}
          categories={categories}
          starts={starts}
          ends={ends}
          cancel={`/forecast/scenarios/${id}`}
          initial={{
            name: change?.name ?? "",
            direction: change ? directionOf(change.amount, kind) : "spend_more",
            amount: change ? toRupeeInput(Math.abs(change.amount)) : "",
            categoryId: change?.categoryId ?? "",
            kind: change?.kind ?? "one_time",
            startMonth: change?.startMonth ?? first,
            endMonth: change?.endMonth ?? "",
            growth: change?.yearlyGrowthBps ? toRupeeInput(change.yearlyGrowthBps) : "",
          }}
        />
        {change && (
          <form action={removeChange.bind(null, id, change.id)} className="border-t border-rule pt-6">
            <Button type="submit" look="danger">Delete change</Button>
          </form>
        )}
      </PageBody>
    </>
  );
}
