import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { DELETED_NAME, eraseOwnThings } from "./lib/accountDelete";
import { isLeaving } from "./lib/accounts";
import { syncChatsOf } from "./lib/chats";
import { checkPassword } from "./lib/checkPassword";
import { logActivity } from "./lib/activity";
import { getCurrentUser, isAdmin, loadActiveAdmins, loadTeamOf, requireAccount } from "./lib/auth";
import { DELETE_WORKING_DAYS } from "./lib/constants";
import { addWorkingDays } from "./lib/dates";
import { queueAccountDeletedEmail } from "./lib/email";
import { appError } from "./lib/errors";
import { queuePush } from "./lib/push";
import { getSettingDoc, isUserRef, writeSetting } from "./lib/settings";
import { runsCadence } from "./lib/teams";
import { endOtherSessions } from "./passwords";

/**
 * Deleting your own account (the team's call, 31 Dec 2026). It's switched off at once, like a
 * deactivation, and for `DELETE_WORKING_DAYS` signing in offers one thing: to keep it. After that
 * (`users.deletesAt`) everything about the person is erased for good, and their email can be
 * invited again. What they did stays in the team's record, as `DELETED_NAME`'s.
 */

/** Deletes the caller's account, once their password is checked. Answers with when it's for good. */
export const start = action({
  args: { password: v.string() },
  returns: v.number(),
  handler: async (ctx, { password }): Promise<number> => {
    const { userId, email } = await ctx.runQuery(internal.passwords.caller, {});
    await checkPassword(ctx, email, password);
    const deletesAt: number = await ctx.runMutation(internal.accountDelete.applyStart, {});
    // This phone stays, to show how long there is to change their mind.
    await endOtherSessions(ctx, userId);
    return deletesAt;
  },
});

/** `start`, after the password: it checks its caller again itself. */
export const applyStart = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const user = await requireAccount(ctx);
    const team = await loadTeamOf(ctx, user);
    if (team !== null && team.headId === user._id) {
      throw appError(
        "INVALID_ARGUMENT",
        `You're the head of ${team.name}. Hand it over first, in My team.`
      );
    }
    if (runsCadence(user)) {
      const noTeam = await ctx.db
        .query("users")
        .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", undefined).eq("isActive", true))
        .take(500);
      if (!noTeam.some((other) => other._id !== user._id && runsCadence(other))) {
        throw appError("INVALID_ARGUMENT", "You're the only one running Cadence.");
      }
    } else if (isAdmin(user) && (await loadActiveAdmins(ctx, user.teamId)).length <= 1) {
      throw appError(
        "INVALID_ARGUMENT",
        "You're the only admin. Make someone else an admin first, in People."
      );
    }

    const deletesAt = addWorkingDays(Date.now(), DELETE_WORKING_DAYS);
    await ctx.db.patch("users", user._id, { isActive: false, pushToken: undefined, deletesAt });
    await syncChatsOf(ctx, user);
    // The same entries as a deactivation, so the days they're gone never count as missed logs.
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.deactivated",
      before: { isActive: true },
      after: { isActive: false, deletesAt },
    });
    if (!runsCadence(user)) {
      await queuePush(
        ctx,
        await loadActiveAdmins(ctx, user.teamId),
        {
          kind: "to_check",
          title: `${user.name} deleted their account`,
          body: "Give their open tasks to someone else.",
          url: "/activity",
        },
        { except: user._id }
      );
    }
    await queueAccountDeletedEmail(ctx, user._id, deletesAt);
    return deletesAt;
  },
});

/** Signed in again before the time is up: keeps the account, just as it was. */
export const cancel = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (user === null) throw appError("UNAUTHENTICATED", "Please sign in to continue.");
    if (user.deletesAt === undefined) return null;
    if (!isLeaving(user)) {
      throw appError("INVALID_ARGUMENT", "It's too late: this account has been deleted.");
    }
    await ctx.db.patch("users", user._id, { isActive: true, deletesAt: undefined });
    await syncChatsOf(ctx, user);
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.reactivated",
      before: { isActive: false },
      after: { isActive: true },
    });
    return null;
  },
});

/** Hourly (crons.ts): accounts whose time is up. */
export const eraseDue = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const due = await ctx.db
      .query("users")
      .withIndex("by_deletesAt", (q) => q.gt("deletesAt", 0).lte("deletesAt", Date.now()))
      .take(20);
    for (const user of due) {
      const { _id: userId, email, name, teamId } = user;
      await syncChatsOf(ctx, user);
      await eraseOwnThings(ctx, user);
      // They checked the admins' work: nobody is named for it now, so the other admins do.
      const checker = (await getSettingDoc(ctx, teamId, "adminTaskReviewer"))?.value ?? null;
      if (isUserRef(checker) && (checker.userId === userId || checker.email === email)) {
        await writeSetting(ctx, teamId, "adminTaskReviewer", null);
      }
      const invites = await ctx.db
        .query("invites")
        .withIndex("by_email", (q) => q.eq("email", email))
        .take(100);
      for (const invite of invites) {
        await scrubLater(ctx, "invite", invite._id);
        await ctx.db.delete("invites", invite._id);
      }
      await scrubLater(ctx, "user", userId);
      // An entry keeps a name, not whose it is: one a teammate has too is left, as it may be theirs.
      const namesakes = await ctx.db
        .query("users")
        .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", teamId))
        .take(500);
      const isShared = namesakes.some((other) => other._id !== userId && other.name === name);
      await ctx.scheduler.runAfter(0, internal.accountDelete.scrubMentions, {
        teamId,
        email,
        name: isShared ? undefined : name,
        cursor: null,
      });
      await ctx.db.patch("users", userId, {
        name: DELETED_NAME,
        email: "",
        title: "",
        about: undefined,
        pictureId: undefined,
        pushToken: undefined,
        mutedPushes: undefined,
        emailVerificationTime: undefined,
        needsProfile: undefined,
        deletesAt: undefined,
        erasedAt: Date.now(),
      });
    }
    return due.length;
  },
});

async function scrubLater(
  ctx: MutationCtx,
  entityType: "user" | "invite",
  entityId: Id<"users"> | Id<"invites">
): Promise<void> {
  await ctx.scheduler.runAfter(0, internal.accountDelete.scrubActivity, {
    entityType,
    entityId,
    paginationOpts: { numItems: 200, cursor: null },
  });
}

const PERSONAL = ["name", "email", "title", "about"];

function withoutPersonal(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !PERSONAL.includes(key)));
}

/** Takes someone's name, email and words about themselves out of the log's entries about them. */
export const scrubActivity = internalMutation({
  args: {
    entityType: v.union(v.literal("user"), v.literal("invite")),
    entityId: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  returns: v.null(),
  handler: async (ctx, { entityType, entityId, paginationOpts }) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("activity")
      .withIndex("by_entityType_and_entityId", (q) =>
        q.eq("entityType", entityType).eq("entityId", entityId)
      )
      .paginate(paginationOpts);
    for (const entry of page) {
      await ctx.db.patch("activity", entry._id, {
        before: withoutPersonal(entry.before),
        after: withoutPersonal(entry.after),
      });
    }
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.accountDelete.scrubActivity, {
        entityType,
        entityId,
        paginationOpts: { numItems: paginationOpts.numItems, cursor: continueCursor },
      });
    }
    return null;
  },
});

type Entry = Pick<Doc<"activity">, "before" | "after">;

/** An entry about something else, without the person it mentions; null when it doesn't. */
function withoutMention(entry: Doc<"activity">, email: string, name?: string): Entry | null {
  const { action, entityType } = entry;
  const swap = (value: unknown): unknown => (value === name ? DELETED_NAME : value);
  const clean = (side: unknown): unknown => {
    if (typeof side !== "object" || side === null || Array.isArray(side)) return side;
    const fields = side as Record<string, unknown>;
    if (entityType === "setting") {
      return fields.email === email ? { ...fields, email: DELETED_NAME } : side;
    }
    if (entityType === "invite") return fields.email === email ? withoutPersonal(side) : side;
    if (name === undefined) return side;
    if (action === "team.head_changed") return { ...fields, name: swap(fields.name) };
    if (action === "chat.person_removed") return { ...fields, person: swap(fields.person) };
    if (action === "chat.people_added" && Array.isArray(fields.people)) {
      return { ...fields, people: fields.people.map(swap) };
    }
    return side;
  };
  const cleaned = { before: clean(entry.before), after: clean(entry.after) };
  const isSame =
    JSON.stringify(cleaned) === JSON.stringify({ before: entry.before, after: entry.after });
  return isSame ? null : cleaned;
}

/** Takes someone's email and name out of the team's other entries: settings, invites, chats, heads. */
export const scrubMentions = internalMutation({
  args: {
    teamId: v.optional(v.id("teams")),
    email: v.string(),
    name: v.optional(v.string()),
    cursor: v.union(v.string(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, { cursor, ...who }) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("activity")
      .withIndex("by_teamId", (q) => q.eq("teamId", who.teamId))
      .paginate({ numItems: 200, cursor });
    for (const entry of page) {
      const cleaned = withoutMention(entry, who.email, who.name);
      if (cleaned !== null) await ctx.db.patch("activity", entry._id, cleaned);
    }
    if (!isDone) {
      await ctx.scheduler.runAfter(0, internal.accountDelete.scrubMentions, {
        ...who,
        cursor: continueCursor,
      });
    }
    return null;
  },
});
