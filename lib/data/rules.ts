import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { categories, categoryRules, transactions, transactionSplits } from "@/lib/db/schema";
import { MIN_PATTERN, rulesFor } from "@/lib/domain/merchant";
import { categoryFor } from "@/lib/domain/statement";
import { TransactionError } from "./transactions";

export type CategoryRule = { id: string; pattern: string; categoryId: string; categoryName: string; kind: "expense" | "income" | "investment"; archived: boolean };

export async function listRules(db: Db): Promise<CategoryRule[]> {
  return db
    .select({
      id: categoryRules.id,
      pattern: categoryRules.pattern,
      categoryId: categoryRules.categoryId,
      categoryName: categories.name,
      kind: categories.kind,
      archived: categories.archived,
    })
    .from(categoryRules)
    .innerJoin(categories, eq(categoryRules.categoryId, categories.id))
    .orderBy(asc(categoryRules.pattern));
}

async function checked(db: Db, input: { pattern: string; categoryId: string }) {
  const pattern = input.pattern.trim().replace(/\s+/g, " ").toLowerCase();
  if (pattern.length < MIN_PATTERN) throw new TransactionError(`Use at least ${MIN_PATTERN} letters.`);
  if (pattern.length > 100) throw new TransactionError("Keep the text under 100 characters.");
  const [category] = await db.select().from(categories).where(eq(categories.id, input.categoryId));
  if (!category?.parentId || category.kind === "investment") throw new TransactionError("Pick a spending or income category.");
  return { pattern, categoryId: category.id };
}

/** Saving the same text again changes its category. */
export async function createRule(db: Db, input: { pattern: string; categoryId: string }): Promise<string> {
  const values = await checked(db, input);
  const [rule] = await db
    .insert(categoryRules)
    .values(values)
    .onConflictDoUpdate({ target: categoryRules.pattern, set: { categoryId: values.categoryId } })
    .returning({ id: categoryRules.id });
  return rule.id;
}

export async function updateRule(db: Db, id: string, input: { pattern: string; categoryId: string }): Promise<void> {
  const values = await checked(db, input);
  const [same] = await db.select().from(categoryRules).where(eq(categoryRules.pattern, values.pattern));
  if (same && same.id !== id) throw new TransactionError("There is already a rule for this text.");
  await db.update(categoryRules).set(values).where(eq(categoryRules.id, id));
}

export async function deleteRule(db: Db, id: string): Promise<void> {
  await db.delete(categoryRules).where(eq(categoryRules.id, id));
}

/** Fills the category where there is none. A longer rule that also matches wins. Returns how many were filled. */
export async function applyRule(db: Db, ruleId: string): Promise<number> {
  return db.transaction(async (tx) => {
    const rules = (await listRules(tx)).filter((rule) => !rule.archived);
    const rule = rules.find((one) => one.id === ruleId);
    if (!rule) throw new TransactionError("This rule no longer exists, or its category is archived.");
    const rows = await tx
      .select({ id: transactionSplits.id, amount: transactionSplits.amount, merchant: transactions.merchant, kind: transactions.kind })
      .from(transactionSplits)
      .innerJoin(transactions, eq(transactionSplits.transactionId, transactions.id))
      .where(and(isNull(transactionSplits.categoryId), inArray(transactions.kind, ["expense", "income"])));
    const ids = rows
      .filter((row) => row.kind === rule.kind && row.merchant.toLowerCase().includes(rule.pattern))
      .filter((row) => categoryFor(row.merchant, rulesFor(row.amount, rules)) === rule.categoryId)
      .map((row) => row.id);
    if (ids.length) await tx.update(transactionSplits).set({ categoryId: rule.categoryId }).where(inArray(transactionSplits.id, ids));
    return ids.length;
  });
}
