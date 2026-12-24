import { z } from "zod";
import { parseRupees } from "./money";

const DAY = "Enter a day from 1 to 31";

export const settingsForm = z.object({
  monthStartDay: z.coerce.number(DAY).int(DAY).min(1, DAY).max(31, DAY),
  safetyAmount: z.string().transform((value, context) => {
    const paise = value.trim() ? parseRupees(value) : 0;
    if (paise !== null && paise >= 0) return paise;
    context.addIssue({ code: "custom", message: "Enter an amount without a minus sign, such as 20,000" });
    return z.NEVER;
  }),
});
