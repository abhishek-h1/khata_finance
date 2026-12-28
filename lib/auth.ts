import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { isAllowedEmail } from "./allowed-email";
import { getDb } from "./db";
import * as schema from "./db/schema";

async function createAuth() {
  const db = await getDb();
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30 },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!isAllowedEmail(user.email, user.emailVerified)) throw new APIError("FORBIDDEN", { message: "not_allowed" });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [owner] = await db.select().from(schema.user).where(eq(schema.user.id, session.userId));
            if (!isAllowedEmail(owner?.email, owner?.emailVerified)) throw new APIError("FORBIDDEN", { message: "not_allowed" });
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

const store = globalThis as unknown as { khataAuth?: ReturnType<typeof createAuth> };

export function getAuth() {
  store.khataAuth ??= createAuth().catch((error) => {
    store.khataAuth = undefined;
    throw error;
  });
  return store.khataAuth;
}

/** Local development only. `next build` and `next start` always run in production mode. */
function devBypass(): boolean {
  return process.env.NODE_ENV === "development" && process.env.DEV_SKIP_SIGN_IN === "1";
}

/**
 * Call this first in every page under app/(app), every server action and every route handler.
 * A test fails if one is missing. The layout and page of one request share a single look-up.
 */
export const requireUser = cache(async (): Promise<{ email: string }> => {
  if (devBypass()) return { email: "dev@localhost" };
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  if (!session || !isAllowedEmail(session.user.email, session.user.emailVerified)) redirect("/sign-in");
  return { email: session.user.email };
});
