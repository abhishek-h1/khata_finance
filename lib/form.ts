import type { z } from "zod";

/** What every form action returns. `values` refills the form after an error. */
export type FormState = { errors?: Record<string, string>; message?: string; values?: Record<string, string> };

export function formValues(data: FormData): Record<string, string> {
  return Object.fromEntries([...data.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** Validates a form. Gives back either the parsed data or a FormState to return from the action. */
export function parseForm<T extends z.ZodType>(
  schema: T,
  data: FormData,
): { ok: true; data: z.output<T> } | { ok: false; state: FormState } {
  const values = formValues(data);
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return { ok: false, state: { message: "Not saved yet. Check the fields below.", errors, values } };
}
