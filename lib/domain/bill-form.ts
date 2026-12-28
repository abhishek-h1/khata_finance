import { z } from "zod";
import { isDay } from "./dates";
import { parseRupees } from "./money";

/** Bill amounts are what is owed, so they are zero or more. */
const owed = (empty: number | null) =>
  z.string().default("").transform((value, context) => {
    const paise = value.trim() === "" ? empty : parseRupees(value);
    if (paise === null || paise < 0) {
      context.addIssue({ code: "custom", message: "Enter an amount, such as 12,500" });
      return z.NEVER;
    }
    return paise;
  });

export const billForm = z
  .object({ billDate: z.string().refine(isDay, "Pick a date"), totalDue: owed(null), minimumDue: owed(0), dueDate: z.string().refine(isDay, "Pick a date") })
  .refine((value) => value.minimumDue <= value.totalDue, { path: ["minimumDue"], message: "The minimum cannot be more than the total" });
