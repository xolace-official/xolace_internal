/// <reference types="vite/client" />
/// <reference types="node" />
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { exportJWK, exportPKCS8, generateKeyPair } from "jose";
import { expect } from "vitest";

import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { AppErrorCode, AppErrorData } from "./lib/errors";
import schema from "./schema";

// Test-only helpers. The file name has two dots, so Convex never deploys it.

export const modules = import.meta.glob("./**/*.*s");

// Tests never reach the internet. A change that notifies someone sends its push for real once it's
// saved, and Expo's answer ("no such phone") would wipe the test's phone, sometimes before the test
// was done with it. Every push is accepted here; a test that needs another answer stubs fetch.
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://api.resend.com/")) return Response.json({ id: "test" });
  const messages = JSON.parse(String(init?.body ?? "[]")) as unknown[];
  return new Response(JSON.stringify({ data: messages.map(() => ({ status: "ok" })) }));
};

export function createTestConvex() {
  return convexTest({ schema, modules });
}

export type TestConvex = ReturnType<typeof createTestConvex>;

/** Convex Auth needs signing keys to issue tokens; generate a throwaway pair per run. */
export async function setupAuthEnv(): Promise<void> {
  const keys = await generateKeyPair("RS256", { extractable: true });
  const privateKey = await exportPKCS8(keys.privateKey);
  const publicKey = await exportJWK(keys.publicKey);
  process.env.JWT_PRIVATE_KEY = privateKey.trimEnd().replace(/\n/g, " ");
  process.env.JWKS = JSON.stringify({ keys: [{ use: "sig", ...publicKey }] });
  process.env.CONVEX_SITE_URL = "https://cadence-test.convex.site";
  process.env.SITE_URL = "http://localhost:8081";
  process.env.AUTH_LOG_LEVEL = "ERROR";
}

/** The code of this email's pending invite, as the admin would send it. */
export async function inviteCodeFor(t: TestConvex, email: string): Promise<string | undefined> {
  const normalized = email.trim().toLowerCase();
  return await t.run(async (ctx) => {
    const invites = await ctx.db
      .query("invites")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .collect();
    return invites.find((invite) => invite.usedAt === undefined)?.code;
  });
}

/**
 * Signs up through Convex Auth. Without an `inviteCode` it uses the code of the email's pending
 * invite, or a code that matches nothing when there is no invite.
 */
export async function signUp(
  t: TestConvex,
  params: {
    email: string;
    password?: string;
    name?: string;
    inviteCode?: string;
    inviteProof?: string;
  }
) {
  const inviteCode = params.inviteCode ?? (await inviteCodeFor(t, params.email)) ?? "NOINVITE";
  return await t.action(api.auth.signIn, {
    provider: "password",
    params: {
      password: "correct-horse-battery",
      name: "Test User",
      ...params,
      inviteCode,
      flow: "signUp",
    },
  });
}

export function signIn(t: TestConvex, params: { email: string; password?: string }) {
  return t.action(api.auth.signIn, {
    provider: "password",
    params: { password: "correct-horse-battery", ...params, flow: "signIn" },
  });
}

/** The team `seed:run` made. */
export async function seededTeamId(t: TestConvex): Promise<Id<"teams">> {
  return await t.run(async (ctx) => (await ctx.db.query("teams").first())!._id);
}

/** Inserts a user directly (bypassing auth) and returns a client signed in as them. */
export async function insertUser(
  t: TestConvex,
  user: {
    email: string;
    role: "admin" | "member";
    isActive?: boolean;
    title?: string;
    teamId?: Id<"teams">;
  }
) {
  const userId: Id<"users"> = await t.run(async (ctx) =>
    ctx.db.insert("users", {
      teamId: user.teamId,
      name: user.email.split("@")[0],
      email: user.email,
      title: user.title ?? (user.role === "admin" ? "COO" : "CTO"),
      role: user.role,
      isActive: user.isActive ?? true,
      timezone: "Africa/Accra",
    })
  );
  // Convex Auth's identity subject is "<userId>|<sessionId>".
  const asUser = t.withIdentity({ subject: `${userId}|test-session` });
  return { userId, asUser };
}

function appErrorData(error: unknown): AppErrorData | null {
  if (!(error instanceof ConvexError)) return null;
  const data: unknown = typeof error.data === "string" ? JSON.parse(error.data) : error.data;
  return data as AppErrorData;
}

/** Asserts that `promise` rejects with an app error (convex/lib/errors.ts) with this code. */
export async function expectAppError(promise: Promise<unknown>, code: AppErrorCode) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  expect(error, `expected a ${code} error`).not.toBeNull();
  const data = appErrorData(error);
  expect(data?.code).toBe(code);
  return data;
}

/** Gives someone a picture, which finishing their profile needs. */
export async function givePicture(t: TestConvex, userId: Id<"users">): Promise<void> {
  await t.run(async (ctx) => {
    const pictureId = await ctx.storage.store(new Blob(["me"], { type: "image/png" }));
    await ctx.db.patch("users", userId, { pictureId });
  });
}
