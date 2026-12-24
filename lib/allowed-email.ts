/** Only the one address in ALLOWED_EMAIL may use the app. With nothing set, nobody can. */
export function isAllowedEmail(email: string | null | undefined, verified: boolean | null | undefined): boolean {
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  return Boolean(allowed && verified && email && email.trim().toLowerCase() === allowed);
}
