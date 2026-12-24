import type { Metadata } from "next";
import { Amount, Button, EmptyState, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { listGoals, type Goal } from "@/lib/data/goals";
import { getDb } from "@/lib/db";
import { formatMonth, monthOf, today, type Month } from "@/lib/domain/dates";
import { monthlyNeeded } from "@/lib/domain/goal";
import { sum } from "@/lib/domain/money";
import { archiveGoal, saveGoal, saveGoalEntry } from "./actions";
import { EntryForm, GoalForm } from "./forms";

export const metadata: Metadata = { title: "Savings goals" };

export default async function GoalsPage() {
  await requireUser();
  const goals = await listGoals(await getDb());
  const month = monthOf(today());
  const active = goals.filter((goal) => !goal.archived);
  const finished = goals.filter((goal) => goal.archived);

  return (
    <>
      <PageCover title="Savings goals" back="/accounts">
        <p className="mt-3 text-on-cover-soft">Set aside so far</p>
        <Amount value={sum(active.map((goal) => goal.saved))} className="text-4xl font-semibold" />
        <p className="mt-1 text-on-cover-soft">A note of your plan. Account balances and safe to spend don&apos;t change.</p>
      </PageCover>
      <PageBody>
        {active.length === 0 && <EmptyState title="No goals yet">Add one below, such as a trip or an emergency fund.</EmptyState>}
        {active.map((goal) => <Card key={goal.id} goal={goal} month={month} />)}

        <details open={active.length === 0}>
          <summary className="disclosure min-h-11 py-2 text-link">Add a goal</summary>
          <div className="rounded-2xl bg-surface p-4">
            <GoalForm save={saveGoal} />
          </div>
        </details>

        {finished.length > 0 && (
          <details>
            <summary className="disclosure min-h-11 py-2 text-link">Archived goals</summary>
            <ul className="divide-y divide-rule rounded-2xl bg-surface px-4">
              {finished.map((goal) => (
                <li key={goal.id} className="flex min-h-14 items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{goal.name}</span>
                  <form action={archiveGoal.bind(null, goal.id, false)}>
                    <Button type="submit" look="plain">Restore</Button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </PageBody>
    </>
  );
}

function Card({ goal, month }: { goal: Goal; month: Month }) {
  const reached = goal.saved >= goal.target;
  const share = Math.min(100, (goal.saved / goal.target) * 100);
  return (
    <section className="grid grid-cols-1 gap-3 rounded-2xl bg-surface p-4">
      <h2 className="truncate font-extrabold">{goal.name}</h2>
      <p>
        <Amount value={goal.saved} className="text-2xl font-semibold" /> <span className="text-ink-soft">of <Amount value={goal.target} /></span>
      </p>
      <div aria-hidden className="h-2 rounded-full bg-shade">
        <div className="h-2 rounded-full bg-link" style={{ width: `${share}%` }} />
      </div>
      <p className="text-ink-soft">
        {reached ? "Reached." : <><Amount value={goal.target - goal.saved} /> to go.</>}
        {!reached && goal.targetMonth && (
          goal.targetMonth < month
            ? ` It was needed by ${formatMonth(goal.targetMonth)}.`
            : <> Set aside <Amount value={monthlyNeeded(goal.target, goal.saved, month, goal.targetMonth)} /> a month until {formatMonth(goal.targetMonth)}.</>
        )}
      </p>
      <details>
        <summary className="disclosure min-h-11 px-0! py-2 text-link">Add or take out money</summary>
        <div className="grid gap-4 pt-2">
          <EntryForm id={goal.id} save={saveGoalEntry.bind(null, goal.id)} />
          <form action={archiveGoal.bind(null, goal.id, true)}>
            <Button type="submit" look="plain">Archive goal</Button>
          </form>
        </div>
      </details>
    </section>
  );
}
