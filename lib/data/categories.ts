import { asc, eq, or } from "drizzle-orm";
import { cache } from "react";
import type { Db } from "@/lib/db";
import { categories } from "@/lib/db/schema";

export type Category = typeof categories.$inferSelect;
export type MainCategory = Category & { children: Category[] };
export type CategoryKind = Category["kind"];

/** A change that breaks a category rule. The message is safe to show. */
export class CategoryError extends Error {}

const ordered = (db: Db) => db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name));
/** Shared by everything drawn for a page. */
const categoryRows = cache(async (db: Db) => ordered(db));

/** Main categories with their subcategories. Archived ones are left out by default. */
export async function listCategories(db: Db, options: { archived?: boolean } = {}): Promise<MainCategory[]> {
  const rows = (await categoryRows(db)).filter((row) => options.archived || !row.archived);
  return rows
    .filter((row) => row.parentId === null)
    .map((main) => ({ ...main, children: rows.filter((row) => row.parentId === main.id) }));
}

export async function getCategory(db: Db, id: string): Promise<Category | null> {
  const [category] = await db.select().from(categories).where(eq(categories.id, id));
  return category ?? null;
}

async function mustGet(db: Db, id: string): Promise<Category> {
  const category = await getCategory(db, id);
  if (!category) throw new CategoryError("This category no longer exists.");
  return category;
}

/** The parent must be a main category, because there are only two levels. */
async function mustGetParent(db: Db, id: string): Promise<Category> {
  const parent = await mustGet(db, id);
  if (parent.parentId) throw new CategoryError("Pick a main category, not a subcategory.");
  if (parent.archived) throw new CategoryError(`Restore ${parent.name} first.`);
  return parent;
}

/** Subcategories of one parent cannot share a name, ignoring capitals. Archived ones count too. */
function checkName(rows: Category[], parentId: string | null, name: string, ownId?: string) {
  if (!parentId) return;
  const wanted = name.toLowerCase();
  const taken = rows.find((row) => row.parentId === parentId && row.id !== ownId && row.name.toLowerCase() === wanted);
  if (!taken) return;
  throw new CategoryError(
    taken.archived ? `${taken.name} is already there, but archived. Restore it instead.` : `${taken.name} is already there. Use a different name.`,
  );
}

const nextOrder = (rows: Category[], parentId: string | null) =>
  Math.max(-1, ...rows.filter((row) => row.parentId === parentId).map((row) => row.sortOrder)) + 1;

export async function createCategory(db: Db, input: { name: string; parentId: string | null; kind: CategoryKind }): Promise<string> {
  return db.transaction(async (tx) => {
    const parent = input.parentId ? await mustGetParent(tx, input.parentId) : null;
    const parentId = parent?.id ?? null;
    const rows = await ordered(tx);
    checkName(rows, parentId, input.name);
    const [created] = await tx
      .insert(categories)
      .values({ name: input.name, parentId, kind: parent?.kind ?? input.kind, sortOrder: nextOrder(rows, parentId) })
      .returning({ id: categories.id });
    return created.id;
  });
}

/** Renames, moves, or both at once. A moved subcategory goes last under its new parent. */
export async function updateCategory(db: Db, id: string, change: { name?: string; parentId?: string | null }): Promise<void> {
  await db.transaction(async (tx) => {
    const category = await mustGet(tx, id);
    const name = change.name ?? category.name;
    const parentId = change.parentId === undefined ? category.parentId : change.parentId;
    const moved = parentId !== category.parentId;
    if (moved) {
      if (!category.parentId || !parentId) throw new CategoryError("Only a subcategory can be moved, and only under a main category.");
      const parent = await mustGetParent(tx, parentId);
      if (parent.kind !== category.kind) throw new CategoryError("Pick a main category of the same type.");
    }
    const rows = await ordered(tx);
    checkName(rows, parentId, name, id);
    await tx
      .update(categories)
      .set({ name, parentId, sortOrder: moved ? nextOrder(rows, parentId) : category.sortOrder })
      .where(eq(categories.id, id));
  });
}

export async function renameCategory(db: Db, id: string, name: string): Promise<void> {
  await updateCategory(db, id, { name });
}

export async function moveCategory(db: Db, id: string, parentId: string): Promise<void> {
  await updateCategory(db, id, { parentId });
}

/**
 * Categories are archived, never deleted. Archiving a main category archives its subcategories.
 * Restoring a subcategory restores its parent. Restoring a main category restores only itself.
 */
export async function setCategoryArchived(db: Db, id: string, archived: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    const category = await mustGet(tx, id);
    const other = archived ? eq(categories.parentId, id) : category.parentId ? eq(categories.id, category.parentId) : undefined;
    await tx.update(categories).set({ archived }).where(or(eq(categories.id, id), other));
  });
}
