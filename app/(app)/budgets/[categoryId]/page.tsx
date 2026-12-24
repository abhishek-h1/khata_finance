import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Button, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { budgetsFor, recentAverage } from "@/lib/data/budgets";
import { getCategory } from "@/lib/data/categories";
import { getSettings } from "@/lib/data/settings";
import { getDb } from "@/lib/db";
import { monthOf, periodFor, today } from "@/lib/domain/dates";
import { formatPaise, toRupeeInput } from "@/lib/domain/money";
import { saveBudget, stopBudget } from "../actions";
import { BudgetForm } from "../budget-form";

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetPage({ params }: { params: Promise<{ categoryId: string }> }) {
  await requireUser();
  const { categoryId } = await params;
  const db = await getDb();
  const category = z.uuid().safeParse(categoryId).success ? await getCategory(db, categoryId) : null;
  if (!category || category.kind !== "expense") notFound();

  const day = today();
  const { monthStartDay } = await getSettings(db);
  const [limits, average] = await Promise.all([
    budgetsFor(db, monthOf(periodFor(day, monthStartDay).start)),
    recentAverage(db, category.id, day, monthStartDay),
  ]);
  const limit = limits.get(category.id);

  return (
    <>
      <PageCover title={category.name} />
      <PageBody>
        <BudgetForm
          action={saveBudget.bind(null, category.id)}
          amount={limit ? toRupeeInput(limit) : ""}
          hint={average > 0 ? `Average of the last 3 months: ${formatPaise(average)}` : undefined}
        />
        {limit !== undefined && (
          <form action={stopBudget.bind(null, category.id)} className="grid justify-items-start gap-2 border-t border-rule pt-6">
            <p className="text-ink-soft">Removing it applies from this month. Earlier months keep their limit.</p>
            <Button type="submit" look="danger">Remove budget</Button>
          </form>
        )}
      </PageBody>
    </>
  );
}
