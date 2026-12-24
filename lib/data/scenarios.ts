import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { scenarioChanges, scenarios } from "@/lib/db/schema";
import type { ChangeInput } from "@/lib/domain/scenario";

export type ScenarioChange = typeof scenarioChanges.$inferSelect;
export type Scenario = typeof scenarios.$inferSelect & { changes: ScenarioChange[] };

export async function listScenarios(db: Db): Promise<Scenario[]> {
  const [all, changes] = await Promise.all([
    db.select().from(scenarios).orderBy(asc(scenarios.createdAt), asc(scenarios.name)),
    db.select().from(scenarioChanges).orderBy(asc(scenarioChanges.startMonth), asc(scenarioChanges.name)),
  ]);
  return all.map((scenario) => ({ ...scenario, changes: changes.filter((change) => change.scenarioId === scenario.id) }));
}

export async function createScenario(db: Db, name: string): Promise<string> {
  const [row] = await db.insert(scenarios).values({ name }).returning({ id: scenarios.id });
  return row.id;
}

export async function renameScenario(db: Db, id: string, name: string): Promise<void> {
  await db.update(scenarios).set({ name }).where(eq(scenarios.id, id));
}

export async function setScenarioEnabled(db: Db, id: string, enabled: boolean): Promise<void> {
  await db.update(scenarios).set({ enabled }).where(eq(scenarios.id, id));
}

/** Its changes go with it. Nothing else depends on a scenario. */
export async function deleteScenario(db: Db, id: string): Promise<void> {
  await db.delete(scenarios).where(eq(scenarios.id, id));
}

export async function addChange(db: Db, scenarioId: string, input: ChangeInput): Promise<string> {
  const [row] = await db.insert(scenarioChanges).values({ ...input, scenarioId }).returning({ id: scenarioChanges.id });
  return row.id;
}

export async function updateChange(db: Db, id: string, input: ChangeInput): Promise<void> {
  await db.update(scenarioChanges).set(input).where(eq(scenarioChanges.id, id));
}

export async function deleteChange(db: Db, id: string): Promise<void> {
  await db.delete(scenarioChanges).where(eq(scenarioChanges.id, id));
}

/** The copy starts switched off, so the forecast does not count everything twice. */
export async function copyScenario(db: Db, id: string): Promise<string> {
  return db.transaction(async (tx) => {
    const source = (await listScenarios(tx)).find((scenario) => scenario.id === id);
    if (!source) throw new Error("This scenario no longer exists.");
    const [row] = await tx.insert(scenarios).values({ name: `${source.name} (copy)`.slice(0, 60), enabled: false }).returning({ id: scenarios.id });
    if (source.changes.length) {
      await tx.insert(scenarioChanges).values(
        source.changes.map(({ name, kind, amount, categoryId, startMonth, endMonth, yearlyGrowthBps }) => ({
          scenarioId: row.id, name, kind, amount, categoryId, startMonth, endMonth, yearlyGrowthBps,
        })),
      );
    }
    return row.id;
  });
}
