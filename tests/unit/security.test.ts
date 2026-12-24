import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isAllowedEmail } from "@/lib/allowed-email";
import { testDb } from "../db";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("who may sign in", () => {
  it("allows only the verified owner", () => {
    vi.stubEnv("ALLOWED_EMAIL", "Me@Example.com");
    expect(isAllowedEmail("me@example.com", true)).toBe(true);
    expect(isAllowedEmail("me@example.com", false)).toBe(false);
    expect(isAllowedEmail("other@example.com", true)).toBe(false);
    vi.stubEnv("ALLOWED_EMAIL", "");
    expect(isAllowedEmail("", true)).toBe(false);
  });

  it("refuses to create a user or a session for anyone else", async () => {
    vi.stubEnv("ALLOWED_EMAIL", "me@example.com");
    vi.stubEnv("BETTER_AUTH_SECRET", "a-test-secret-that-is-long-enough-123");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    const db = await testDb();
    vi.doMock("@/lib/db", () => ({ getDb: async () => db }));
    (globalThis as { khataAuth?: unknown }).khataAuth = undefined;
    const { getAuth } = await import("@/lib/auth");
    const { internalAdapter } = await (await getAuth()).$context;
    const source = { method: "oauth" as const };
    await expect(internalAdapter.createUser({ email: "x@example.com", name: "X", emailVerified: true }, source)).rejects.toThrow();
    const owner = await internalAdapter.createUser({ email: "me@example.com", name: "Me", emailVerified: true }, source);
    expect((await internalAdapter.createSession(owner.id)).userId).toBe(owner.id);
    vi.stubEnv("ALLOWED_EMAIL", "changed@example.com");
    await expect(internalAdapter.createSession(owner.id)).rejects.toThrow();
  });
});

// A page or action without requireUser() would be open to the whole internet.
describe("every screen and action checks the user", () => {
  const files = readdirSync("app", { recursive: true, encoding: "utf8" }).map((file) => path.join("app", file));
  const open = [path.join("app", "sign-in"), path.join("app", "api", "auth")];
  const guarded = files.filter((file) => !open.some((folder) => file.startsWith(folder)));

  it.each(guarded.filter((file) => /(page|layout)\.tsx$/.test(file) && file !== path.join("app", "layout.tsx")))("%s", (file) =>
    expect(readFileSync(file, "utf8")).toContain("await requireUser()"));

  // app/api/cron routes check CRON_SECRET instead, because no person is signed in.
  it.each(guarded.filter((file) => /(actions|route)\.ts$/.test(file)))("%s", (file) => {
    const functions = readFileSync(file, "utf8").split(/^export async function /m).slice(1);
    const check = file.startsWith(path.join("app", "api", "cron")) ? "CRON_SECRET" : "await requireUser()";
    expect(functions.length).toBeGreaterThan(0);
    for (const body of functions) expect(body, body.split("(")[0]).toContain(check);
  });

  it("keeps server actions in files named actions.ts", () => {
    const stray = guarded.filter((file) => /\.tsx?$/.test(file) && !file.endsWith("actions.ts") && /^\s*["']use server["']/m.test(readFileSync(file, "utf8")));
    expect(stray).toEqual([]);
  });
});
