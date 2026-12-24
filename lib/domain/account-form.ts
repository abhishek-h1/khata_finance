import { z } from "zod";
import { isDay } from "./dates";
import { parseRupees } from "./money";

export const ACCOUNT_KINDS = {
  bank: "Bank account",
  card: "Credit card",
  cash: "Cash",
  wallet: "Wallet",
  investment: "Investment",
  loan: "Loan",
} as const;

/** A field that is empty, or not on the form at all, becomes null. */
const blankToNull = (value: unknown) =>
  value === undefined || (typeof value === "string" && value.trim() === "") ? null : value;
const dayNumber = z.preprocess(blankToNull, z.coerce.number().int().min(1).max(31).nullable());
const rupees = (message: string) =>
  z.string().transform((value, context) => {
    const paise = parseRupees(value);
    if (paise === null) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return paise;
  });

/** Turns the account form into database values. The person types what they owe as a positive number. */
export const accountForm = z
  .object({
    name: z.string().trim().min(1, "Give the account a name").max(60, "Keep the name under 60 characters"),
    kind: z.enum(["bank", "card", "cash", "wallet", "investment", "loan"]),
    institution: z.preprocess(blankToNull, z.string().trim().max(60).nullable()),
    last4: z.preprocess(blankToNull, z.string().regex(/^\d{4}$/, "Enter only the last 4 digits").nullable()),
    openingBalance: rupees("Enter an amount, such as 25,000"),
    openingDate: z.string().refine(isDay, "Pick a date"),
    billingDay: dayNumber,
    dueDay: dayNumber,
    creditLimit: z.preprocess(blankToNull, rupees("Enter an amount, such as 2,00,000").nullable()),
  })
  .superRefine((value, context) => {
    if (value.kind !== "card") return;
    if (!value.billingDay) context.addIssue({ code: "custom", path: ["billingDay"], message: "Enter the day the bill is made, 1 to 31" });
    if (!value.dueDay) context.addIssue({ code: "custom", path: ["dueDay"], message: "Enter the day payment is due, 1 to 31" });
  })
  .transform((value) => {
    const owed = value.kind === "card" || value.kind === "loan";
    const card = value.kind === "card";
    return {
      ...value,
      openingBalance: owed && value.openingBalance !== 0 ? -value.openingBalance : value.openingBalance,
      billingDay: card ? value.billingDay : null,
      dueDay: card ? value.dueDay : null,
      creditLimit: card ? value.creditLimit : null,
    };
  });
