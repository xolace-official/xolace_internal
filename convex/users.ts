import { v } from "convex/values";

import { internal } from "./_generated/api";

import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { deleteSessionTokens, revokeUserSessions } from "./lib/accounts";
import { logActivity } from "./lib/activity";
import {
  assertCanManage,
  countActiveAdmins,
  getCurrentUser,
  isAdmin,
  loadTeamOf,
  requirePersonToManage,
  requireSuperAdmin,
  requireUser,
} from "./lib/auth";
import { leaveGroups, syncChatsOf } from "./lib/chats";
import { emailIsOn } from "./lib/email";
import {
  ACCESS_AREAS,
  ACCESS_OF_ROLE,
  accessOf,
  isWithin,
  reaches,
  setByHand,
  type Access,
} from "./lib/access";
import { appError } from "./lib/errors";
import {
  accessValidator,
  pushKindValidator,
  roleValidator,
  someAccessValidator,
  teamStatusValidator,
} from "./lib/validators";
import { getUserSetting } from "./lib/settings";
import { runsCadence } from "./lib/teams";

/**
 * Whether an email already has a password account. Sign-up refuses those before Convex Auth
 * sees them (convex/auth.ts). Internal: never exposed, so it can't be used to probe who's here.
 */
export const emailHasAccount = internalQuery({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { email }) => {
    const account = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) =>
        q.eq("provider", "password").eq("providerAccountId", email)
      )
      .unique();
    return account !== null;
  },
});

/**
 * The rest of a deactivation's sign-out (convex/lib/accounts.ts → revokeUserSessions): leftover
 * refresh tokens of ended sessions, then the remaining sessions from before the deactivation
 * (reactivated meanwhile, their new sessions are left alone).
 */
export const finishSigningOut = internalMutation({
  args: {
    userId: v.id("users"),
    before: v.number(),
    sessionIds: v.array(v.id("authSessions")),
  },
  returns: v.null(),
  handler: async (ctx, { userId, before, sessionIds }) => {
    const leftover: typeof sessionIds = [];
    for (const sessionId of sessionIds) {
      if (!(await deleteSessionTokens(ctx, sessionId))) leftover.push(sessionId);
    }
    if (leftover.length > 0) {
      await ctx.scheduler.runAfter(0, internal.users.finishSigningOut, {
        userId,
        before,
        sessionIds: leftover,
      });
      return null;
    }
    await revokeUserSessions(ctx, userId, before);
    return null;
  },
});

/** What the app sees of a user: no push token or auth internals. */
const publicUserValidator = v.object({
  _id: v.id("users"),
  _creationTime: v.number(),
  name: v.string(),
  email: v.string(),
  title: v.string(),
  role: roleValidator,
  can: accessValidator, // their level in each part (convex/lib/access.ts)
  isActive: v.boolean(),
  timezone: v.string(),
  about: v.string(), // empty until they write one
  picture: v.union(v.string(), v.null()), // its address; null: show their initials
  deletesAt: v.union(v.number(), v.null()), // they deleted their account: when it's erased
  isDeleted: v.boolean(), // they deleted it, erased yet or not
});

async function toPublicUser(ctx: QueryCtx, user: Doc<"users">) {
  return {
    _id: user._id,
    _creationTime: user._creationTime,
    name: user.name,
    email: user.email,
    title: user.title,
    role: user.role,
    can: accessOf(user),
    isActive: user.isActive,
    timezone: user.timezone,
    about: user.about ?? "",
    picture: user.pictureId === undefined ? null : await ctx.storage.getUrl(user.pictureId),
    deletesAt: user.deletesAt ?? null,
    isDeleted: user.deletesAt !== undefined || user.erasedAt !== undefined,
  };
}

/**
 * The signed-in user, or null when signed out. Deliberately returns deactivated users
 * too (with `isActive: false`) so the app can explain why it is signing them out. Only you see
 * which notifications you turned off.
 */
export const me = query({
  args: {},
  returns: v.union(
    v.null(),
    publicUserValidator.extend({
      mutedPushes: v.array(pushKindValidator),
      needsEmailConfirm: v.boolean(), // not confirmed yet, and this deployment can email them
      needsProfile: v.boolean(), // just joined, and hasn't finished or skipped their profile
      isSuperAdmin: v.boolean(),
      // Their team, whatever state it's in: the app shows its setup, or that it's paused or closing.
      team: v.union(
        v.null(),
        v.object({
          name: v.string(),
          about: v.string(),
          logo: v.union(v.string(), v.null()),
          status: teamStatusValidator,
          headId: v.union(v.id("users"), v.null()),
          headName: v.union(v.string(), v.null()),
          setupStep: v.union(v.number(), v.null()),
          closesAt: v.union(v.number(), v.null()),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (user === null) return null;
    const team = await loadTeamOf(ctx, user);
    const head = team?.headId === undefined ? null : await ctx.db.get("users", team.headId);
    return {
      ...(await toPublicUser(ctx, user)),
      mutedPushes: user.mutedPushes ?? [],
      needsEmailConfirm: user.emailVerificationTime === undefined && emailIsOn(),
      needsProfile: user.needsProfile ?? false,
      isSuperAdmin: runsCadence(user),
      team:
        team === null
          ? null
          : {
              name: team.name,
              about: team.about ?? "",
              logo: team.logoId === undefined ? null : await ctx.storage.getUrl(team.logoId),
              status: team.status,
              headId: team.headId ?? null,
              headName: head?.name ?? null,
              setupStep: team.setupStep ?? null,
              closesAt: team.closesAt ?? null,
            },
    };
  },
});

/** Everyone on the team, active and deactivated, sorted by name. */
export const list = query({
  args: {},
  returns: v.array(publicUserValidator),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const users = await ctx.db
      .query("users")
      .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", user.teamId))
      .take(500);
    const people = await Promise.all(users.map((person) => toPublicUser(ctx, person)));
    return people.sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Super admin: everyone on one team, active and deactivated, sorted by name. None for a bad id. */
export const ofTeam = query({
  args: { teamId: v.string() },
  returns: v.array(publicUserValidator),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const teamId = ctx.db.normalizeId("teams", args.teamId);
    if (teamId === null) return [];
    const users = await ctx.db
      .query("users")
      .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", teamId))
      .take(500);
    const people = await Promise.all(users.map((person) => toPublicUser(ctx, person)));
    return people.sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Super admin: someone on any team, with what their page needs to know. Null for a bad id. */
export const oneOfTeam = query({
  args: { userId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      person: publicUserValidator,
      headId: v.union(v.id("users"), v.null()),
      activeAdmins: v.number(),
      isReviewer: v.boolean(), // they check the team's admins' work (Team rules)
    })
  ),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const userId = ctx.db.normalizeId("users", args.userId);
    const user = userId === null ? null : await ctx.db.get("users", userId);
    if (user?.teamId === undefined) return null;
    const reviewer = await getUserSetting(ctx, user.teamId, "adminTaskReviewer");
    return {
      person: await toPublicUser(ctx, user),
      headId: (await loadTeamOf(ctx, user))?.headId ?? null,
      activeAdmins: await countActiveAdmins(ctx, user.teamId),
      isReviewer: reviewer?._id === user._id,
    };
  },
});

/** People, manage: activate or deactivate a user. Deactivating signs them out everywhere. */
export const setActive = mutation({
  args: { userId: v.id("users"), isActive: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, isActive }) => {
    const { admin, user } = await requirePersonToManage(ctx, userId);
    if (user.isActive === isActive) return null;
    if (!isActive && user._id === admin._id) {
      throw appError("INVALID_ARGUMENT", "You can't deactivate your own account.");
    }
    await assertCanManage(ctx, admin, user);
    if (user.deletesAt !== undefined || user.erasedAt !== undefined) {
      throw appError(
        "INVALID_ARGUMENT",
        "They deleted their account. Only they can keep it, by signing in."
      );
    }
    if (!isActive) {
      if (isAdmin(user) && (await countActiveAdmins(ctx, user.teamId)) <= 1) {
        throw appError("INVALID_ARGUMENT", "Cadence needs at least one active admin.");
      }
    }

    // Deactivated: signed out everywhere, out of their groups, and no pushes to their phone (convex/push.ts).
    await ctx.db.patch(
      "users",
      userId,
      isActive ? { isActive } : { isActive, pushToken: undefined }
    );
    if (!isActive) {
      await revokeUserSessions(ctx, userId);
      await leaveGroups(ctx, userId);
    }
    await syncChatsOf(ctx, { ...user, isActive });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: admin._id,
      entityType: "user",
      entityId: userId,
      action: isActive ? "user.reactivated" : "user.deactivated",
      before: { isActive: user.isActive },
      after: { isActive },
    });
    return null;
  },
});

/** People, manage: make a user an admin or a member. More than one admin is allowed. */
export const setRole = mutation({
  args: { userId: v.id("users"), role: roleValidator },
  returns: v.null(),
  handler: async (ctx, { userId, role }) => {
    const { admin, user } = await requirePersonToManage(ctx, userId);
    if (user.role === role) return null;
    await assertCanManage(ctx, admin, user);
    if (!isWithin(ACCESS_OF_ROLE[role], accessOf(admin))) {
      throw appError("FORBIDDEN", "You can't give someone more than you can do yourself.");
    }
    if (isAdmin(user) && user.isActive && (await countActiveAdmins(ctx, user.teamId)) <= 1) {
      throw appError("INVALID_ARGUMENT", "Cadence needs at least one active admin.");
    }

    // A role is a fresh start: levels set by hand go.
    await ctx.db.patch("users", userId, { role, access: undefined });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: admin._id,
      entityType: "user",
      entityId: userId,
      action: "user.role_changed",
      before: { role: user.role },
      after: { role },
    });
    return null;
  },
});

/** People, manage: set someone's level in one or more parts. Never your own, nor more than you have. */
export const setAccess = mutation({
  args: { userId: v.id("users"), access: someAccessValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { admin, user } = await requirePersonToManage(ctx, args.userId);
    if (user._id === admin._id) {
      throw appError("INVALID_ARGUMENT", "You can't change what you can do yourself.");
    }
    await assertCanManage(ctx, admin, user);
    const before = accessOf(user);
    const after: Access = { ...before, ...args.access };
    const changed = ACCESS_AREAS.filter((area) => after[area] !== before[area]);
    const mine = accessOf(admin);
    if (changed.some((area) => !reaches(mine, area, after[area]))) {
      throw appError("FORBIDDEN", "You can't give someone more than you can do yourself.");
    }
    if (changed.length === 0) return null;

    await ctx.db.patch("users", user._id, { access: setByHand(user.role, after) });
    const only = (access: Access) =>
      Object.fromEntries(changed.map((area) => [area, access[area]]));
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: admin._id,
      entityType: "user",
      entityId: user._id,
      action: "user.access_changed",
      before: only(before),
      after: only(after),
    });
    return null;
  },
});
