import type { Metadata } from "next";
import { Button, Notice } from "@/components/ui";
import { signInWithGoogle } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="cover-bg grid min-h-dvh content-end px-6 pb-[max(3rem,env(safe-area-inset-bottom))] text-on-cover sm:content-center">
      <div className="mx-auto grid w-full max-w-sm gap-6">
        <div>
          <h1 className="text-6xl font-extrabold tracking-tight">Khata</h1>
          <p className="mt-2 text-lg text-on-cover-soft">Your accounts, spending and what comes next.</p>
        </div>
        {error && <div className="text-ink"><Notice>That Google account can&apos;t be used here. Sign in with the owner&apos;s account.</Notice></div>}
        <form action={signInWithGoogle}>
          <Button type="submit" className="w-full !bg-white !text-cover">Sign in with Google</Button>
        </form>
      </div>
    </main>
  );
}
