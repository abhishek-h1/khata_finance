import { z } from "zod";
import { isDay } from "./dates";
import { parseRupees } from "./money";

/** What a transfer counts as depends on where the money goes. */
export function transferKind(toAccountKind: string): "card_payment" | "investment" | "account" {
  if (toAccountKind === "card") return "card_payment";
  return toAccountKind === "investment" ? "investment" : "account";
}

export const transferForm = z
  .object({
    fromAccountId: z.uuid("Pick the account the money leaves"),
    toAccountId: z.uuid("Pick the account the money goes to"),
    amount: z.string().transform((value, context) => {
      const paise = parseRupees(value);
      if (paise === null || paise <= 0) {
        context.addIssue({ code: "custom", message: "Enter an amount above zero, such as 5,000" });
        return z.NEVER;
      }
      return paise;
    }),
    date: z.string().refine(isDay, "Pick a date"),
    note: z.string().trim().max(500, "Keep the note under 500 characters").default(""),
    categoryId: z.preprocess((value) => (value ? value : null), z.uuid("Pick a category").nullable()),
  })
  .refine((value) => value.fromAccountId !== value.toAccountId, { path: ["toAccountId"], message: "Pick two different accounts" });

/** The real balance the person typed. For cards and loans it is what they owe, so it is stored as negative. */
export function realBalance(input: string, accountKind: string): number | null {
  const paise = parseRupees(input);
  if (paise === null || paise < 0) return null;
  return (accountKind === "card" || accountKind === "loan") && paise !== 0 ? -paise : paise;
}
