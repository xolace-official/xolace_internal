import { v } from "convex/values";

import { internalMutation, mutation, query } from "./_generated/server";
import {
  findUnusedInvite,
  findUsableInvite,
  findUserByEmail,
  freshInviteCode,
  isValidEmail,
  normalizeEmail,
} from "./lib/accounts";
import { logActivity } from "./lib/activity";
import { loadTeamOf, requireAdmin } from "./lib/auth";
import { queueInviteEmail } from "./lib/email";
import { appError } from "./lib/errors";
import { checkDomain } from "./lib/heads";
import { roleValidator } from "./lib/validators";
import schema from "./schema";
import { inTeam } from "./lib/teams";

/** Admin: every invite, newest first, with the codes of pending ones (admins only). */
export const list = query({
  args: {},
  returns: v.array(schema.doc("invites")),
  handler: async (ctx) => {
    const admin = await requireAdmin(ctx);
    const invites = await ctx.db
      .query("invites")
      .withIndex("by_teamId", (q) => q.eq("teamId", admin.teamId))
      .order("desc")
      .take(200);
    // A new head is the super admin's to invite: with its code, an admin could take the team over.
    return invites.filter((invite) => invite.isHead !== true);
  },
});

/**
 * Signed out, joining: who an invite is for, once they've given its email and code, so a team's
 * head starts with their name filled in. Null for anything that couldn't sign up, which is all
 * sign-up itself says. A mutation only because queries don't read the clock.
 */
export const open = mutation({
  args: { email: v.string(), code: v.string() },
  returns: v.union(
    v.null(),
    v.object({ isHead: v.boolean(), name: v.string(), teamName: v.string() })
  ),
  handler: async (ctx, args) => {
    if (args.email.length > 320 || args.code.length > 64) return null;
    const invite = await findUsableInvite(ctx, normalizeEmail(args.email), args.code);
    if (invite === null) return null;
    const team = invite.teamId === undefined ? null : await ctx.db.get("teams", invite.teamId);
    return {
      isHead: invite.isHead ?? false,
      name: invite.name ?? "",
      teamName: team?.name ?? "",
    };
  },
});

/** Admin: invite an email to sign up with the given role and title. Comes with a code, emailed to them. */
export const create = mutation({
  args: { email: v.string(), role: roleValidator, title: v.string() },
  returns: v.id("invites"),
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const email = normalizeEmail(args.email);
    const title = args.title.trim();
    if (!isValidEmail(email)) throw appError("INVALID_ARGUMENT", "Enter a valid email address.");
    if (title.length === 0) throw appError("INVALID_ARGUMENT", "Enter a title, e.g. CTO.");
    checkDomain(await loadTeamOf(ctx, admin), email);
    if ((await findUserByEmail(ctx, email)) !== null) {
      throw appError("CONFLICT", "Someone with this email already has an account.");
    }
    const pending = await findUnusedInvite(ctx, email);
    if (pending !== null) {
      // One team per email, so another team's invite counts too (this admin can't see that one).
      throw appError(
        "CONFLICT",
        inTeam(pending, admin.teamId) === null
          ? "This email can't be invited: it's already in use on Cadence."
          : "This email already has a pending invite."
      );
    }

    const { code, expiresAt } = freshInviteCode(Date.now());
    const inviteId = await ctx.db.insert("invites", {
      teamId: admin.teamId,
      email,
      role: args.role,
      title,
      invitedBy: admin._id,
      code,
      expiresAt,
    });
    await queueInviteEmail(ctx, inviteId);
    await logActivity(ctx, {
      teamId: admin.teamId,
      actorId: admin._id,
      entityType: "invite",
      entityId: inviteId,
      action: "invite.created",
      after: { email, role: args.role, title, expiresAt },
    });
    return inviteId;
  },
});

/**
 * Admin: a new code for a pending invite, valid for another INVITE_DAYS. The old code stops
 * working, and the new one is emailed. Use it when a code expired, was lost, or the invite predates codes.
 */
export const renew = mutation({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const admin = await requireAdmin(ctx);
    const invite = inTeam(await ctx.db.get("invites", inviteId), admin.teamId);
    if (invite === null || invite.isHead === true) {
      throw appError("NOT_FOUND", "That invite doesn't exist.");
    }
    if (invite.usedAt !== undefined) {
      throw appError("INVALID_ARGUMENT", "This invite has already been used.");
    }

    const { code, expiresAt } = freshInviteCode(Date.now());
    await ctx.db.patch("invites", inviteId, { code, expiresAt });
    await queueInviteEmail(ctx, inviteId);
    // The code itself is never written to the activity log.
    await logActivity(ctx, {
      teamId: admin.teamId,
      actorId: admin._id,
      entityType: "invite",
      entityId: inviteId,
      action: "invite.code_renewed",
      before: { expiresAt: invite.expiresAt ?? null },
      after: { expiresAt },
    });
    return null;
  },
});

/**
 * CLI only: a new code for a pending invite, printed for the person running it. Needed to
 * bootstrap the first admin, who can't see codes in the app before they've joined.
 *
 *   bunx convex run invites:newCode "{email:'coo@example.com'}"
 */
export const newCode = internalMutation({
  args: { email: v.string() },
  returns: v.object({ email: v.string(), code: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const invite = await findUnusedInvite(ctx, email);
    if (invite === null) throw appError("NOT_FOUND", `No pending invite for ${email}.`);

    const { code, expiresAt } = freshInviteCode(Date.now());
    await ctx.db.patch("invites", invite._id, {
      code,
      expiresAt,
      emailStatus: undefined,
      proofHash: undefined,
    });
    await logActivity(ctx, {
      teamId: invite.teamId,
      entityType: "invite",
      entityId: invite._id,
      action: "invite.code_renewed",
      before: { expiresAt: invite.expiresAt ?? null },
      after: { expiresAt, source: "cli" },
    });
    return { email, code, expiresAt };
  },
});

/** Admin: withdraw an invite that hasn't been used yet. */
export const revoke = mutation({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const admin = await requireAdmin(ctx);
    const invite = inTeam(await ctx.db.get("invites", inviteId), admin.teamId);
    if (invite === null || invite.isHead === true) {
      throw appError("NOT_FOUND", "That invite doesn't exist.");
    }
    if (invite.usedAt !== undefined) {
      throw appError(
        "INVALID_ARGUMENT",
        "This invite has already been used. Deactivate the user instead."
      );
    }

    await ctx.db.delete("invites", inviteId);
    await logActivity(ctx, {
      teamId: admin.teamId,
      actorId: admin._id,
      entityType: "invite",
      entityId: inviteId,
      action: "invite.revoked",
      before: { email: invite.email, role: invite.role, title: invite.title },
    });
    return null;
  },
});
