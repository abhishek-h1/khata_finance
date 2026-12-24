import { z } from "zod";
import { addMonths, type Month } from "./dates";
import { forecast, type PlannedChange } from "./forecast";
import { parseRupees, type Paise } from "./money";

export const DIRECTIONS = {
  spend_more: "Spend more",
  spend_less: "Spend less",
  earn_more: "Earn more",
  earn_less: "Earn less",
} as const;
export type Direction = keyof typeof DIRECTIONS;

/** People type a positive amount; this puts the sign on. */
export const signedAmount = (direction: Direction, amount: Paise): Paise => (direction === "spend_more" || direction === "earn_less" ? -amount : amount);

/** Only the signed amount is stored, so the wording comes back from it and the category. */
export function directionOf(amount: Paise, categoryKind?: string | null): Direction {
  if (categoryKind === "income") return amount < 0 ? "earn_less" : "earn_more";
  if (categoryKind === "expense") return amount < 0 ? "spend_more" : "spend_less";
  return amount < 0 ? "spend_more" : "earn_more";
}

export const monthsFrom = (first: Month, count: number): Month[] => Array.from({ length: count }, (_, index) => addMonths(first, index));

export const scenarioName = z.object({ name: z.string().trim().min(1, "Give it a name.").max(60, "Keep the name under 60 characters.") });

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pick a month.");

/** `starts` are the months a change may start in. */
export function changeForm(starts: Month[]) {
  return z
    .object({
      name: scenarioName.shape.name,
      direction: z.enum(Object.keys(DIRECTIONS) as [Direction, ...Direction[]]),
      amount: z.string().transform((value, context) => {
        const paise = parseRupees(value);
        if (paise !== null && paise > 0) return paise;
        context.addIssue({ code: "custom", message: "Enter an amount above zero, such as 5,000" });
        return z.NEVER;
      }),
      categoryId: z.union([z.literal(""), z.uuid()]).default(""),
      kind: z.enum(["one_time", "recurring"]),
      startMonth: month.refine((value) => starts.includes(value), "Pick a month inside the forecast."),
      endMonth: z.union([z.literal(""), month]).default(""),
      // A percentage in hundredths is basis points: 5 becomes 500.
      growth: z.string().default("").transform((value, context) => {
        if (!value.trim()) return 0;
        const bps = parseRupees(value);
        if (bps !== null && bps >= 0 && bps <= 10_000) return bps;
        context.addIssue({ code: "custom", message: "Enter a percentage from 0 to 100, such as 5" });
        return z.NEVER;
      }),
    })
    .refine((form) => form.kind === "one_time" || !form.endMonth || form.endMonth >= form.startMonth, {
      path: ["endMonth"],
      message: "The end month cannot be before the start month.",
    })
    .transform(({ direction, amount, categoryId, endMonth, growth, ...form }) => ({
      ...form,
      amount: signedAmount(direction, amount),
      categoryId: categoryId || null,
      endMonth: form.kind === "recurring" && endMonth ? endMonth : null,
      yearlyGrowthBps: form.kind === "recurring" ? growth : 0,
    }));
}
export type ChangeInput = z.output<ReturnType<typeof changeForm>>;

type Base = Parameters<typeof forecast>[0];
type Scenario = { id: string; name: string; enabled: boolean; changes: PlannedChange[] };

/** Current pace, each scenario on its own, then everything switched on together. */
export function compare(base: Base, scenarios: Scenario[]) {
  const run = (changes: PlannedChange[]) => forecast({ ...base, changes });
  return {
    current: run([]),
    alone: scenarios.map((scenario) => ({ id: scenario.id, name: scenario.name, result: run(scenario.changes) })),
    together: run(scenarios.filter((scenario) => scenario.enabled).flatMap((scenario) => scenario.changes)),
  };
}

/**
 * Whether the balance stays at or above the safety amount with this purchase, on top of `base.changes`.
 * If not, `later` is the first start month in the forecast when it would.
 */
export function affordability(base: Base, change: PlannedChange, safety: Paise): { fits: boolean; later: Month | null } {
  const fits = (startMonth: Month) => forecast({ ...base, changes: [...base.changes, { ...change, startMonth }] }).lowest.balance >= safety;
  if (fits(change.startMonth)) return { fits: true, later: null };
  return { fits: false, later: monthsFrom(base.firstMonth, 12).find((start) => start > change.startMonth && fits(start)) ?? null };
}
