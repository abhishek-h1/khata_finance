import { z } from "zod";
import { isDay } from "./dates";
import { formatPaise, parseRupees, sum, type Paise } from "./money";

const checkbox = z.preprocess((value) => value === "on", z.boolean());

/** Turns the add form into database values. The person types a positive amount; the sign is applied here. */
export const transactionForm = z
  .object({
    amount: z.string().transform((value, context) => {
      const paise = parseRupees(value);
      if (paise === null || paise <= 0) {
        context.addIssue({ code: "custom", message: "Enter an amount above zero, such as 120" });
        return z.NEVER;
      }
      return paise;
    }),
    kind: z.enum(["expense", "income"]),
    refund: checkbox,
    accountId: z.uuid("Pick an account"),
    categoryId: z.preprocess((value) => (value ? value : null), z.uuid("Pick a category").nullable()),
    date: z.string().refine(isDay, "Pick a date"),
    merchant: z.string().trim().max(300, "Keep this under 300 characters").default(""),
    note: z.string().trim().max(500, "Keep the note under 500 characters").default(""),
    oneTime: checkbox,
  })
  .transform(({ refund, ...value }) => ({
    ...value,
    // A refund stays an expense, but the money comes back in.
    amount: value.kind === "expense" && !refund ? -value.amount : value.amount,
    oneTime: value.kind === "expense" && value.oneTime,
  }));

type SplitResult = { ok: true; splits: { categoryId: string | null; amount: Paise }[] } | { ok: false; message: string };

/**
 * Reads the split rows (splitCategory0, splitAmount0, ...) of the edit form.
 * The person types positive amounts, and each part takes the sign of the whole.
 */
export function readSplits(values: Record<string, string>, total: Paise, categoryId: string | null): SplitResult {
  if (values.split !== "on") return { ok: true, splits: [{ categoryId, amount: total }] };
  const splits: { categoryId: string | null; amount: Paise }[] = [];
  for (let row = 0; `splitAmount${row}` in values; row++) {
    const amount = parseRupees(values[`splitAmount${row}`]);
    const category = z.uuid().nullable().safeParse(values[`splitCategory${row}`] || null);
    if (amount === null || amount <= 0 || !category.success) return { ok: false, message: "Give every part an amount above zero." };
    splits.push({ categoryId: category.data, amount: total < 0 ? -amount : amount });
  }
  if (splits.length < 2) return { ok: false, message: "A split needs at least two parts." };
  const left = Math.abs(total) - Math.abs(sum(splits.map((split) => split.amount)));
  if (left !== 0) {
    return { ok: false, message: `The parts must add up to ${formatPaise(Math.abs(total))}. ${formatPaise(Math.abs(left))} ${left > 0 ? "is left to assign" : "too much"}.` };
  }
  return { ok: true, splits };
}
