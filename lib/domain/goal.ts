import { z } from "zod";
import type { Month } from "./dates";
import { parseRupees, type Paise } from "./money";

/**
 * How much to set aside each month, counting this month and the target month.
 * Rounded up to a whole rupee. A month that has passed counts as one month.
 */
export function monthlyNeeded(target: Paise, saved: Paise, month: Month, targetMonth: Month): Paise {
  const index = (value: Month) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
  const months = Math.max(1, index(targetMonth) - index(month) + 1);
  return Math.ceil(Math.max(0, target - saved) / months / 100) * 100;
}

const amount = z.string().transform((value, context) => {
  const paise = parseRupees(value);
  if (paise === null || paise <= 0) {
    context.addIssue({ code: "custom", message: "Enter an amount above zero, such as 25,000" });
    return z.NEVER;
  }
  return paise;
});

export const goalForm = z.object({
  name: z.string().trim().min(1, "Give the goal a name").max(60, "Keep the name under 60 characters"),
  target: amount,
  targetMonth: z
    .string()
    .regex(/^$|^\d{4}-(0[1-9]|1[0-2])$/, "Pick a month, or leave it empty")
    .transform((value) => value || null),
});

export const goalEntryForm = z.object({ amount, direction: z.enum(["add", "take"]) });
