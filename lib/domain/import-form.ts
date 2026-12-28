import { z } from "zod";
import { isDay } from "./dates";

export const MAX_ROWS = 2000;
export const MAX_DESCRIPTION = 299;

const paise = z.number().int().refine(Number.isSafeInteger);
const row = z.object({
  date: z.string().refine(isDay),
  amount: paise.refine((value) => value !== 0),
  description: z.string().max(MAX_DESCRIPTION),
  reference: z.string().max(100).nullable(),
  balance: paise.nullable(),
});

export const importRows = z.array(row).min(1).max(MAX_ROWS);

/** What the person chose for the row at the same position. */
const decision = z.object({
  action: z.enum(["auto", "new", "skip"]),
  categoryId: z.uuid().nullable(),
  /** An entry already recorded in another account that is the other side of this row. */
  transferWith: z.uuid().nullable(),
  /** The repeating payment this row is. */
  repeatingId: z.uuid().nullable().optional(),
  /** Another of the person's own accounts that the money came from or went to. */
  movedWith: z.uuid().nullable().optional(),
});

export const importRequest = z.object({
  accountId: z.uuid(),
  fileName: z.string().min(1).max(200),
  rows: importRows,
  opening: paise.nullable(),
  closing: paise.nullable(),
  decisions: z.array(decision).max(MAX_ROWS),
  saveAnyway: z.boolean(),
});

export type Decision = z.output<typeof decision>;
