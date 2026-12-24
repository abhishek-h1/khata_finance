import type { Paise } from "./money";

export type BudgetState = "over" | "watch" | "fine";

/** All amounts are positive. `daysPassed` counts today. */
export function budgetStatus({ limit, spent, daysPassed, daysTotal }: { limit: Paise; spent: Paise; daysPassed: number; daysTotal: number }): {
  left: Paise;
  state: BudgetState;
  perDayLeft: Paise;
} {
  const left = limit - spent;
  // "Watch" is spending more than 10% of the limit ahead of the days passed. Kept in whole numbers.
  const ahead = 10 * (spent * daysTotal - limit * daysPassed) > limit * daysTotal;
  const state = spent > limit ? "over" : ahead ? "watch" : "fine";
  const perDayLeft = left > 0 ? Math.floor(left / Math.max(1, daysTotal - daysPassed)) : 0;
  return { left, state, perDayLeft };
}

/**
 * Totals across budgets, counting money once: a main category's limit covers its subcategories,
 * so their own limits are added only when the main category has none.
 */
export function overallBudget(
  mains: { id: string; children: { id: string }[] }[],
  limits: Map<string, Paise>,
  spent: (categoryId: string) => Paise,
): { limit: Paise; spent: Paise } {
  const counted = mains.flatMap((main) => (limits.has(main.id) ? [main.id] : main.children.map((child) => child.id).filter((id) => limits.has(id))));
  return {
    limit: counted.reduce((total, id) => total + limits.get(id)!, 0),
    spent: counted.reduce((total, id) => total + spent(id), 0),
  };
}
