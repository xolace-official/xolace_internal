import {
  getAuthSessionId,
  invalidateSessions,
  modifyAccountCredentials,
} from "@convex-dev/auth/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  type ActionCtx,
  type MutationCtx,
} from "./_generated/server";
import { findUserByEmail, normalizeEmail, revokeUserSessions } from "./lib/accounts";
import { logActivity } from "./lib/activity";
import { assertCanManage, isProtected, requireAccess, requireAccount } from "./lib/auth";
import { MIN_PASSWORD_LENGTH, RESET_CODE, RESET_REJECTED_MESSAGE } from "./lib/constants";
import { emailIsOn, queuePasswordChangedEmail, queueResetEmail } from "./lib/email";
import { accessOf, isWithin } from "./lib/access";
import { appError } from "./lib/errors";
import { newInviteCode, normalizeInviteCode } from "./lib/inviteCodes";
import { checkPassword } from "./lib/checkPassword";
import { hashCode } from "./lib/oneTimeCodes";
import { inTeam } from "./lib/teams";

/**
 * Password reset with a one-time code, from either place: emailed to the person when they ask
 * (`requestReset`; only to an address they've confirmed), or issued by an admin, who taps
 * Reset password on someone's People card and gets a code to hand over. The person
 * enters their email, the code and a new password on the sign-in screen (Forgot password?). The
 * code (8 characters, like invite codes) works once, for `RESET_CODE.hours`, and
 * `RESET_CODE.attempts` wrong tries end it; only its hash is stored. Using it signs the person out
 * everywhere. Every refusal on the reset screen reads the same (`RESET_REJECTED_MESSAGE`), so it
 * never reveals who has an account. The activity log records who issued a code and when one was
 * used, never the code; admins only see those entries.
 */

/** Whether this email has a password to reset (demo people, for one, never signed up). */
async function hasPassword(ctx: MutationCtx, email: string): Promise<boolean> {
  const account = await ctx.db
    .query("authAccounts")
    .withIndex("providerAndAccountId", (q) =>
      q.eq("provider", "password").eq("providerAccountId", email)
    )
    .unique();
  return account !== null;
}

/**
 * A new code for `userId`, replacing any unused one. Returns the code, shown once. An emailed one
 * leaves an admin's working: anyone can ask for an email, so that mustn't cancel it.
 */
async function issueCode(
  ctx: MutationCtx,
  user: Doc<"users">,
  from: Id<"users"> | "cli" | "email"
): Promise<{ code: string; expiresAt: number }> {
  const issuedBy = from === "cli" || from === "email" ? undefined : from;
  const earlier = await ctx.db
    .query("passwordResets")
    .withIndex("by_userId", (q) => q.eq("userId", user._id))
    .take(50);
  for (const row of earlier) {
    if (row.usedAt !== undefined || (from === "email" && row.issuedBy !== undefined)) continue;
    await ctx.db.delete("passwordResets", row._id);
  }
  const code = newInviteCode();
  const expiresAt = Date.now() + RESET_CODE.hours * 60 * 60 * 1000;
  await ctx.db.insert("passwordResets", {
    userId: user._id,
    codeHash: await hashCode(code),
    issuedBy,
    expiresAt,
    attempts: 0,
  });
  // The code itself is never written to the activity log.
  await logActivity(ctx, {
    teamId: user.teamId,
    actorId: issuedBy,
    entityType: "user",
    entityId: user._id,
    action: "user.password_reset_issued",
    after: { expiresAt, ...(issuedBy === undefined ? { source: from } : {}) },
  });
  return { code, expiresAt };
}

/** Admin: a one-time password reset code for someone else on the team. */
export const issueResetCode = mutation({
  args: { userId: v.id("users") },
  returns: v.object({ code: v.string(), expiresAt: v.number() }),
  handler: async (ctx, { userId }) => {
    const admin = await requireAccess(ctx, "people", "manage");
    const user = inTeam(await ctx.db.get("users", userId), admin.teamId);
    if (user === null) throw appError("NOT_FOUND", "That person doesn't exist.");
    if (user._id === admin._id) {
      throw appError(
        "INVALID_ARGUMENT",
        "You're signed in, so you don't need a reset code. Another admin can issue one if you forget your password."
      );
    }
    // With a code you could sign in as them, and they can do more than an admin.
    if (await isProtected(ctx, user)) {
      throw appError("FORBIDDEN", "They reset it themselves, with Forgot password? on sign-in.");
    }
    await assertCanManage(ctx, admin, user);
    // Signed in as them, you'd read what they can: the logs too.
    if (!isWithin(accessOf(user), accessOf(admin))) {
      throw appError("FORBIDDEN", "They can see more than you, so ask the head of your team.");
    }
    if (!user.isActive) {
      throw appError(
        "INVALID_ARGUMENT",
        "Reactivate them first: deactivated people can't sign in."
      );
    }
    if (!(await hasPassword(ctx, user.email))) {
      throw appError("INVALID_ARGUMENT", "They haven't signed up, so they have no password yet.");
    }
    return await issueCode(ctx, user, admin._id);
  },
});

/**
 * CLI only: a reset code for an email, printed for the person running it, for when nobody who
 * could issue one can sign in (e.g. the only admin forgot their password).
 *
 *   bunx convex run passwords:newResetCode "{email:'coo@example.com'}"
 */
export const newResetCode = internalMutation({
  args: { email: v.string() },
  returns: v.object({ email: v.string(), code: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const user = await findUserByEmail(ctx, email);
    if (user === null) throw appError("NOT_FOUND", `No account for ${email}.`);
    if (!user.isActive) throw appError("INVALID_ARGUMENT", `${email} is deactivated.`);
    if (!(await hasPassword(ctx, email))) {
      throw appError("INVALID_ARGUMENT", `${email} hasn't signed up, so has no password yet.`);
    }
    return { email, ...(await issueCode(ctx, user, "cli")) };
  },
});

/**
 * Signed out, from Forgot password?: emails a reset code, if the email has an active account whose
 * address is confirmed. It answers the same either way (only whether this deployment sends email
 * at all), so it never reveals who has an account; lib/email.ts limits how often one goes.
 */
export const requestReset = mutation({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    if (!emailIsOn()) return false;
    if (args.email.length > 320) return true;
    const user = await findUserByEmail(ctx, normalizeEmail(args.email));
    if (user?.isActive === true && user.emailVerificationTime !== undefined) {
      await queueResetEmail(ctx, user._id);
    }
    return true;
  },
});

/** The code for a reset email, made as it's sent; null when they can't use one. */
export const issueEmailedCode = internalMutation({
  args: { userId: v.id("users") },
  returns: v.union(v.null(), v.object({ email: v.string(), code: v.string() })),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    if (user?.isActive !== true || !(await hasPassword(ctx, user.email))) return null;
    const { code } = await issueCode(ctx, user, "email");
    return { email: user.email, code };
  },
});

/**
 * Checks a reset code and, if it's right, uses it up. Returns the user rather than throwing on a
 * wrong code, so the wrong try is counted (a thrown error would roll the count back).
 */
export const useResetCode = internalMutation({
  args: { email: v.string(), code: v.string() },
  returns: v.union(v.null(), v.object({ userId: v.id("users"), email: v.string() })),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const user = await findUserByEmail(ctx, email);
    if (user === null || !user.isActive || !(await hasPassword(ctx, email))) return null;
    const rows = await ctx.db
      .query("passwordResets")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(10);
    const now = Date.now();
    // At most two: one from an admin, one by email. A wrong try counts against both.
    const live = rows.filter(
      (r) => r.usedAt === undefined && r.expiresAt >= now && r.attempts < RESET_CODE.attempts
    );
    const codeHash = await hashCode(normalizeInviteCode(args.code));
    const match = live.find((r) => r.codeHash === codeHash);
    if (match === undefined) {
      for (const row of live) {
        await ctx.db.patch("passwordResets", row._id, { attempts: row.attempts + 1 });
      }
      return null;
    }
    await ctx.db.patch("passwordResets", match._id, { usedAt: now });
    for (const row of live) {
      if (row._id !== match._id) await ctx.db.delete("passwordResets", row._id);
    }
    return { userId: user._id, email };
  },
});

/** After a reset: signs the person out everywhere and records it (never the password). */
export const finishReset = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await revokeUserSessions(ctx, userId);
    await logActivity(ctx, {
      teamId: (await ctx.db.get("users", userId))?.teamId,
      actorId: userId,
      entityType: "user",
      entityId: userId,
      action: "user.password_reset",
    });
    await queuePasswordChangedEmail(ctx, userId);
    return null;
  },
});

/**
 * Signed out, from the sign-in screen: set a new password with a reset code. Like
 * sign-in itself it has no caller to check; the code is the proof. The app signs in with the new
 * password straight after.
 */
export const resetWithCode = action({
  args: { email: v.string(), code: v.string(), newPassword: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.newPassword.length < MIN_PASSWORD_LENGTH) {
      throw appError(
        "INVALID_ARGUMENT",
        `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`
      );
    }
    // Hashing a huge input is slow; nobody's password is this long.
    if (args.newPassword.length > 256 || args.email.length > 320 || args.code.length > 64) {
      throw appError("INVALID_ARGUMENT", RESET_REJECTED_MESSAGE);
    }
    const used = await ctx.runMutation(internal.passwords.useResetCode, {
      email: args.email,
      code: args.code,
    });
    if (used === null) throw appError("INVALID_ARGUMENT", RESET_REJECTED_MESSAGE);
    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: used.email, secret: args.newPassword },
    });
    await ctx.runMutation(internal.passwords.finishReset, { userId: used.userId });
    return null;
  },
});

/** Who is calling, for the actions below (an action can't read the database itself). */
export const caller = internalQuery({
  args: {},
  returns: v.object({ userId: v.id("users"), email: v.string() }),
  handler: async (ctx) => {
    const user = await requireAccount(ctx);
    return { userId: user._id, email: user.email };
  },
});

/** Records a change to the caller's own password or sign-ins (admins see it; never the password). */
export const recordOwnChange = internalMutation({
  args: {
    userId: v.id("users"),
    action: v.union(v.literal("user.password_changed"), v.literal("user.signed_out_elsewhere")),
  },
  returns: v.null(),
  handler: async (ctx, { userId, action: what }) => {
    await logActivity(ctx, {
      teamId: (await ctx.db.get("users", userId))?.teamId,
      actorId: userId,
      entityType: "user",
      entityId: userId,
      action: what,
    });
    if (what === "user.password_changed") await queuePasswordChangedEmail(ctx, userId);
    return null;
  },
});

/** Ends every session of the caller's except the one they're using. */
async function endOtherSessions(ctx: ActionCtx, userId: Id<"users">): Promise<void> {
  const sessionId = await getAuthSessionId(ctx);
  await invalidateSessions(ctx, { userId, except: sessionId === null ? [] : [sessionId] });
}

/**
 * Signed in, from Settings: change your own password. The current one is checked first, with the
 * sign-in screen's limit on wrong tries, so a phone left unlocked isn't enough. Every other phone
 * is signed out; this one stays.
 */
export const change = action({
  args: { current: v.string(), next: v.string() },
  returns: v.null(),
  handler: async (ctx, { current, next }) => {
    const { userId, email } = await ctx.runQuery(internal.passwords.caller, {});
    if (next.length < MIN_PASSWORD_LENGTH) {
      throw appError(
        "INVALID_ARGUMENT",
        `Use at least ${MIN_PASSWORD_LENGTH} characters for your new password.`
      );
    }
    // Hashing a huge input is slow; nobody's password is this long.
    if (next.length > 256) {
      throw appError("INVALID_ARGUMENT", "Use at most 256 characters for your password.");
    }
    await checkPassword(ctx, email, current);
    await modifyAccountCredentials(ctx, {
      provider: "password",
      account: { id: email, secret: next },
    });
    await endOtherSessions(ctx, userId);
    await ctx.runMutation(internal.passwords.recordOwnChange, {
      userId,
      action: "user.password_changed",
    });
    return null;
  },
});

/** Signs the caller out on every other phone. */
export const signOutElsewhere = action({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { userId } = await ctx.runQuery(internal.passwords.caller, {});
    await endOtherSessions(ctx, userId);
    await ctx.runMutation(internal.passwords.recordOwnChange, {
      userId,
      action: "user.signed_out_elsewhere",
    });
    return null;
  },
});
