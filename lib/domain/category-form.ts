import { z } from "zod";

export const CATEGORY_KINDS = {
  expense: "Spending",
  income: "Income",
  investment: "Investment",
} as const;

const blankToNull = (value: unknown) => (value === undefined || value === "" ? null : value);

export const categoryForm = z.object({
  name: z.string().trim().min(1, "Give the category a name").max(40, "Keep the name under 40 characters"),
  /** Empty means a main category. */
  parentId: z.preprocess(blankToNull, z.uuid("Pick a main category").nullable()),
  /** Only used for a new main category. A subcategory takes its parent's kind. */
  kind: z.enum(["expense", "income", "investment"]).default("expense"),
});
