import { v } from "convex/values";

import { internal } from "./_generated/api";
import { env, internalAction, internalMutation, internalQuery } from "./_generated/server";
import { canSignIn } from "./lib/accounts";
import { EMAILED_CODE } from "./lib/constants";
import { longDate, timeGmt } from "./lib/dates";
import {
  accountDeletedEmail,
  confirmEmail,
  headEmail,
  inviteEmail,
  passwordChangedEmail,
  resetEmail,
  superAdminEmail,
  SENDER_NAME,
  teamStoppedEmail,
  type Email,
} from "./lib/emailTemplates";
import { newInviteCode } from "./lib/inviteCodes";
import { hashCode } from "./lib/oneTimeCodes";

/**
 * Sends Cadence's emails through Resend: an invite, confirm your email, reset your password, your
 * password was changed, and (to its head) your team was paused or is closing. They're queued from convex/lib/email.ts and written in
 * convex/lib/emailTemplates.ts. Two settings on the deployment turn them on (never in the app):
 *   bunx convex env set RESEND_API_KEY      the key (pasted when asked)
 *   bunx convex env set RESEND_FROM_EMAIL   an address on a domain verified in Resend
 * Codes are made here, just before they're sent, so a scheduled job never holds one.
 */

const RESEND_URL = "https://api.resend.com/emails";

/** True once Resend has it. `key` makes a repeat of the same email count once. */
async function deliver(to: string, key: string, { subject, text, html }: Email): Promise<boolean> {
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        from: `${SENDER_NAME} <${env.RESEND_FROM_EMAIL}>`,
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (response.ok) return true;
    console.error(`Resend answered ${response.status}: ${await response.text()}`);
  } catch (error) {
    console.error("Resend unreachable", error);
  }
  return false;
}

/** The invite to send, with the hash of its button's proof saved; null once it can't be used. */
export const prepareInvite = internalMutation({
  args: { inviteId: v.id("invites"), proofHash: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      email: v.string(),
      title: v.string(),
      code: v.string(),
      expiresAt: v.number(),
      invitedBy: v.union(v.string(), v.null()),
      // The team it makes them the head of, if it does.
      heads: v.union(v.null(), v.object({ teamName: v.string(), isNew: v.boolean() })),
      isSuperAdmin: v.boolean(),
    })
  ),
  handler: async (ctx, { inviteId, proofHash }) => {
    const invite = await ctx.db.get("invites", inviteId);
    if (invite === null || invite.usedAt !== undefined) return null;
    if (invite.code === undefined || invite.expiresAt === undefined) return null;
    await ctx.db.patch("invites", inviteId, { proofHash });
    const team = invite.teamId === undefined ? null : await ctx.db.get("teams", invite.teamId);
    const admin =
      invite.invitedBy === undefined ? null : await ctx.db.get("users", invite.invitedBy);
    return {
      email: invite.email,
      title: invite.title,
      code: invite.code,
      expiresAt: invite.expiresAt,
      invitedBy: admin?.name ?? null,
      heads:
        invite.isHead !== true || team === null
          ? null
          : { teamName: team.name, isNew: team.status === "setup" },
      isSuperAdmin: invite.isSuperAdmin ?? false,
    };
  },
});

/**
 * How it went, for the admin. Only for the code that was sent: a newer code has its own email.
 * Delivery, not team data, so no activity entry.
 */
export const setInviteEmailStatus = internalMutation({
  args: {
    inviteId: v.id("invites"),
    code: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
  },
  returns: v.null(),
  handler: async (ctx, { inviteId, code, status }) => {
    const invite = await ctx.db.get("invites", inviteId);
    if (invite?.code !== code) return null;
    await ctx.db.patch("invites", inviteId, { emailStatus: status });
    return null;
  },
});

export const sendInvite = internalAction({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const proof = newInviteCode() + newInviteCode();
    const invite = await ctx.runMutation(internal.emails.prepareInvite, {
      inviteId,
      proofHash: await hashCode(proof),
    });
    if (invite === null) return null;
    const common = {
      proof,
      until: longDate(invite.expiresAt),
      siteUrl: env.CONVEX_SITE_URL,
    };
    const isSent = await deliver(
      invite.email,
      `invite-${inviteId}-${invite.expiresAt}`,
      invite.isSuperAdmin
        ? superAdminEmail({ ...invite, ...common })
        : invite.heads === null
          ? inviteEmail({ ...invite, ...common })
          : headEmail({ ...invite, ...invite.heads, ...common })
    );
    await ctx.runMutation(internal.emails.setInviteEmailStatus, {
      inviteId,
      code: invite.code,
      status: isSent ? "sent" : "failed",
    });
    return null;
  },
});

/** Where to write to someone; null for a deactivated person. */
export const addressOf = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get("users", userId);
    return canSignIn(user) ? user.email : null;
  },
});

/** Saves a new confirm code's hash (it replaces the last one); null when there's no need for it. */
export const saveConfirmCode = internalMutation({
  args: { userId: v.id("users"), codeHash: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { userId, codeHash }) => {
    const user = await ctx.db.get("users", userId);
    if (user?.isActive !== true || user.emailVerificationTime !== undefined) return null;
    const earlier = await ctx.db
      .query("emailConfirmations")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    const fresh = {
      userId,
      codeHash,
      expiresAt: Date.now() + EMAILED_CODE.hours * 60 * 60 * 1000,
      attempts: 0,
    };
    if (earlier === null) await ctx.db.insert("emailConfirmations", fresh);
    else await ctx.db.replace("emailConfirmations", earlier._id, fresh);
    return user.email;
  },
});

export const sendConfirm = internalAction({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const code = newInviteCode();
    const codeHash = await hashCode(code);
    const to = await ctx.runMutation(internal.emails.saveConfirmCode, { userId, codeHash });
    if (to === null) return null;
    await deliver(
      to,
      `confirm-${codeHash}`,
      confirmEmail({ siteUrl: env.CONVEX_SITE_URL, code, hours: EMAILED_CODE.hours })
    );
    return null;
  },
});

export const sendReset = internalAction({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const issued = await ctx.runMutation(internal.passwords.issueEmailedCode, { userId });
    if (issued === null) return null;
    const { email, code } = issued;
    await deliver(
      email,
      `reset-${await hashCode(code)}`,
      resetEmail({ siteUrl: env.CONVEX_SITE_URL, email, code, hours: EMAILED_CODE.hours })
    );
    return null;
  },
});

export const sendPasswordChanged = internalAction({
  args: { userId: v.id("users"), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { userId, at }) => {
    const to = await ctx.runQuery(internal.emails.addressOf, { userId });
    if (to === null) return null;
    await deliver(
      to,
      `changed-${userId}-${at}`,
      passwordChangedEmail({
        siteUrl: env.CONVEX_SITE_URL,
        when: `${longDate(at)}, ${timeGmt(at)}`,
      })
    );
    return null;
  },
});

export const sendAccountDeleted = internalAction({
  args: { userId: v.id("users"), deletesAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { userId, deletesAt }) => {
    const to = await ctx.runQuery(internal.emails.addressOf, { userId });
    if (to === null) return null;
    await deliver(
      to,
      `deleted-${userId}-${deletesAt}`,
      accountDeletedEmail({ siteUrl: env.CONVEX_SITE_URL, until: longDate(deletesAt) })
    );
    return null;
  },
});

export const sendTeamStopped = internalAction({
  args: {
    userId: v.id("users"),
    teamName: v.string(),
    closesAt: v.optional(v.number()),
    at: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { userId, teamName, closesAt, at }) => {
    const to = await ctx.runQuery(internal.emails.addressOf, { userId });
    if (to === null) return null;
    await deliver(
      to,
      `stopped-${userId}-${at}`,
      teamStoppedEmail({
        siteUrl: env.CONVEX_SITE_URL,
        teamName,
        closesOn: closesAt === undefined ? undefined : longDate(closesAt),
      })
    );
    return null;
  },
});
