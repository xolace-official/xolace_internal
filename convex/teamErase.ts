import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { saveOtherReviewers } from "./lib/reviewers";
import { eraseOwnThings } from "./lib/accountDelete";
import { queueSync } from "./lib/chats";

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

  // Photos and pictures are files of their own.
  const messages = await db
    .query("chatMessages")
    .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
    .take(BATCH);
  for (const { _id, photoId } of messages) {
    if (photoId !== undefined) await ctx.storage.delete(photoId);
    await db.delete("chatMessages", _id);
  }
  if (messages.length > 0) return true;
  const chats = await db
    .query("chats")
    .withIndex("by_teamId_and_isTeam", (q) => q.eq("teamId", teamId))
    .take(BATCH);
  for (const { _id, pictureId } of chats) {
    if (pictureId !== undefined) await ctx.storage.delete(pictureId);
    await db.delete("chats", _id);
    await queueSync(ctx, _id); // gone here, so Stream deletes it, messages and all
  }
  if (chats.length > 0) return true;

  const rest = [
    () =>
      db
        .query("chatPeople")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("chatSeen")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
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
        .query("feedbackReplies")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("feedbackPeople")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
        .take(BATCH),
    () =>
      db
        .query("feedback")
        .withIndex("by_teamId", (q) => q.eq("teamId", teamId))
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
  for (const person of people) {
    await eraseOwnThings(ctx, person);
    await db.delete("users", person._id);
  }
  if (people.length > 0) {
    const ids = people.map((person) => person._id);
    await ctx.scheduler.runAfter(0, internal.stream.forgetPeople, { ids });
  }
  return people.length > 0;
}
