import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { revokeUserSessions } from "./lib/accounts";

/**
 * Closing a team for good: once its 30 days are up (`teams.closesAt`), everything it had is erased,
 * its people's accounts and pictures included, so their emails can join another team. Until then
 * the super admin can bring it back (`teams.start`, which refuses from that moment on). It works a
 * batch at a time, and a run that's cut short is picked up by the next hour's.
 */

const BATCH = 100;

/** Hourly (crons.ts). */
export const closeDue = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const due = await ctx.db
      .query("teams")
      .withIndex("by_status_and_closesAt", (q) =>
        q.eq("status", "closing").gt("closesAt", 0).lte("closesAt", Date.now())
      )
      .take(20);
    for (const team of due) {
      await ctx.scheduler.runAfter(0, internal.teamErase.erase, { teamId: team._id });
    }
    return due.length;
  },
});

/** Erases a batch of a team whose time is up, and carries on until the team itself is gone. */
export const erase = internalMutation({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    const team = await ctx.db.get("teams", teamId);
    if (team === null || team.status !== "closing") return null;
    if (team.closesAt === undefined || team.closesAt > Date.now()) return null;
    if (await eraseBatch(ctx, teamId)) {
      await ctx.scheduler.runAfter(0, internal.teamErase.erase, { teamId });
      return null;
    }
    for (const file of [team.logoId, team.copyId]) {
      if (file !== undefined) await ctx.storage.delete(file);
    }
    await ctx.db.delete("teams", teamId);
    return null;
  },
});

/** The next batch of whatever is left, its people last; false once there's nothing. */
async function eraseBatch(ctx: MutationCtx, teamId: Id<"teams">): Promise<boolean> {
  const { db } = ctx;
  const tasks = await db
    .query("tasks")
    .withIndex("by_teamId_and_status_and_deadline", (q) => q.eq("teamId", teamId))
    .take(10);
  for (const task of tasks) {
    const comments = await db
      .query("comments")
      .withIndex("by_taskId", (q) => q.eq("taskId", task._id))
      .take(BATCH);
    for (const comment of comments) await db.delete("comments", comment._id);
    await saveOtherReviewers(ctx, task._id, []);
    if (comments.length < BATCH) await db.delete("tasks", task._id);
  }
  if (tasks.length > 0) return true;

  const talks = await db
    .query("talks")
    .withIndex("by_teamId_and_date", (q) => q.eq("teamId", teamId))
    .take(10);
  for (const talk of talks) {
    const mentions = await db
      .query("talkMentions")
      .withIndex("by_talkId", (q) => q.eq("talkId", talk._id))
      .take(BATCH);
    for (const mention of mentions) await db.delete("talkMentions", mention._id);
    if (mentions.length < BATCH) await db.delete("talks", talk._id);
  }
  if (talks.length > 0) return true;

  const rest = [
    () =>
      db
        .query("features")
        .withIndex("by_teamId_and_deadline", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("extensionRequests")
        .withIndex("by_teamId_and_status", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("verifications")
        .withIndex("by_teamId_and_stage_and_decision_and_withdrawnAt", (q) =>
          q.eq("teamId", teamId)
        )
        .take(BATCH),
    () =>
      db
        .query("dailyLogs")
        .withIndex("by_teamId_and_date", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("missedDays")
        .withIndex("by_teamId_and_date", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("talkPoints")
        .withIndex("by_teamId_and_status_and_firstDate", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("invites")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("settings")
        .withIndex("by_teamId_and_key", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("activity")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
  ];
  for (const read of rest) {
    const rows = await read();
    for (const row of rows) await db.delete(row._id);
    if (rows.length > 0) return true;
  }

  const people = await db
    .query("users")
    .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", teamId))
    .take(5);
  for (const person of people) await erasePerson(ctx, person);
  return people.length > 0;
}

/** Someone's account and everything only they had. */
async function erasePerson(ctx: MutationCtx, user: Doc<"users">): Promise<void> {
  const { db } = ctx;
  await revokeUserSessions(ctx, user._id);
  const accounts = await db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q) => q.eq("userId", user._id))
    .take(BATCH);
  for (const row of accounts) await db.delete("authAccounts", row._id);
  for (const table of ["passwordResets", "emailConfirmations", "activitySeen"] as const) {
    const rows = await db
      .query(table)
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .take(BATCH);
    for (const row of rows) await db.delete(table, row._id);
  }
  const sends = await db
    .query("emailSends")
    .withIndex("by_userId_and_kind", (q) => q.eq("userId", user._id))
    .take(BATCH);
  for (const row of sends) await db.delete("emailSends", row._id);
  if (user.pictureId !== undefined) await ctx.storage.delete(user.pictureId);
  await db.delete("users", user._id);
}
