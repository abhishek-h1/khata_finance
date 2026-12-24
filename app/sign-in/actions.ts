"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

// The only action that works without a signed-in user.
export async function signInWithGoogle(): Promise<void> {
  const auth = await getAuth();
  const { url } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: "/", errorCallbackURL: "/sign-in" },
  });
  redirect(url ?? "/sign-in?error=1");
}
