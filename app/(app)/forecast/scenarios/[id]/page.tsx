import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Amount, Button, ButtonLink, Ledger, LedgerRow, PageBody, PageCover } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { forecastInput } from "@/lib/data/forecast";
import { listScenarios, type ScenarioChange } from "@/lib/data/scenarios";
import { getDb } from "@/lib/db";
import { formatMonth, today } from "@/lib/domain/dates";
import { affordability } from "@/lib/domain/scenario";
import { duplicateScenario, removeScenario, saveScenarioName } from "../actions";
import { NameForm } from "../name-form";

export const metadata: Metadata = { title: "Scenario" };

export default async function ScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const db = await getDb();
  const [all, { input, safetyAmount }] = await Promise.all([listScenarios(db), forecastInput(db, today())]);
  const scenario = all.find((one) => one.id === id);
  if (!scenario) notFound();

  const otherChanges = all.filter((one) => one.enabled && one.id !== id).flatMap((one) => one.changes);
  const balance = safetyAmount > 0 ? "your safety amount" : "zero";

  /** One sentence for a one-time cost: can it be afforded, and if not, when. */
  function answer(change: ScenarioChange): string | null {
    if (change.kind !== "one_time" || change.amount >= 0 || change.startMonth < input.firstMonth) return null;
    const rest = scenario!.changes.filter((one) => one.id !== change.id);
    const { fits, later } = affordability({ ...input, changes: [...otherChanges, ...rest] }, change, safetyAmount);
    if (fits) return `Yes, you can afford it: your balance stays above ${balance} all year.`;
    return later
      ? `Not in ${formatMonth(change.startMonth)}: your balance would fall below ${balance}. It stays above from ${formatMonth(later)}.`
      : `Not this year: your balance would fall below ${balance} whichever later month you pick.`;
  }

  return (
    <>
      <PageCover title={scenario.name} back="/forecast" />
      <PageBody>
        <Ledger title="Changes">
          {scenario.changes.length === 0 && <li className="py-3 text-ink-soft">No changes yet. Add a trip, a purchase or a pay rise.</li>}
          {scenario.changes.map((change) => (
            <LedgerRow
              key={change.id}
              href={`/forecast/scenarios/${id}/changes/${change.id}`}
              title={change.name}
              detail={
                change.kind === "one_time"
                  ? `Once, ${formatMonth(change.startMonth)}`
                  : `Every month from ${formatMonth(change.startMonth)}${change.endMonth ? ` to ${formatMonth(change.endMonth)}` : ""}`
              }
              value={<Amount value={change.amount} plus />}
            />
          ))}
        </Ledger>
        {scenario.changes.some((change) => answer(change)) && (
          <p className="text-ink-soft">Can you afford it? Each answer counts the other changes here and your switched-on scenarios.</p>
        )}
        {scenario.changes.map((change) => {
          const text = answer(change);
          return text && (
            <p key={change.id}>
              <span className="font-semibold">{change.name}.</span> {text}
            </p>
          );
        })}
        <ButtonLink href={`/forecast/scenarios/${id}/changes/new`} className="justify-self-start">Add a change</ButtonLink>
        <NameForm action={saveScenarioName.bind(null, id)} name={scenario.name} label="Rename" />
        <div className="flex flex-wrap gap-3 border-t border-rule pt-6">
          <form action={duplicateScenario.bind(null, id)}>
            <Button type="submit" look="plain">Copy scenario</Button>
          </form>
          <form action={removeScenario.bind(null, id)}>
            <Button type="submit" look="danger">Delete scenario</Button>
          </form>
        </div>
      </PageBody>
    </>
  );
}
