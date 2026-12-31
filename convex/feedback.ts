import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v, type Infer } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireAccount, requireUser } from "./lib/auth";
import { ACTIVITY_LIMITS } from "./lib/constants";
import { appError } from "./lib/errors";
import { addFeedback, addReply, canRead, setReaction } from "./lib/feedback";
import { runsCadence } from "./lib/teams";
import { feedbackKindValidator, reactionValidator } from "./lib/validators";
import { userSummaryValidator } from "./lib/views";
import schema from "./schema";

/**
 * Feedback: a problem or a suggestion, sent to people on your team (its head, or anyone else) or to
 * whoever runs Cadence, about the app itself. Only those in it ever read it, admins included; all of
 * them can write back and react. Sent to several people each on their own, it's a separate one for
 * each. Part of the record: never edited or deleted.
 */

/** Someone in it. `person` is null for whoever runs Cadence, who goes by its name, not theirs. */
const someoneValidator = v.object({
  isYou: v.boolean(),
  person: v.union(userSummaryValidator, v.null()),
});
type Someone = Infer<typeof someoneValidator>;
const feedbackView = schema.doc("feedback").extend({
  from: someoneValidator,
  /** Everyone it's for: they all read it, and each other's replies. */
  to: v.array(someoneValidator),
  replies: v.number(),
  lastAt: v.number(),
  /** Which team it came from, for whoever runs Cadence. */
  team: v.union(v.string(), v.null()),
});
/** Replies shown under one piece of feedback, the newest. */
const REPLIES_SHOWN = 200;

/** Whoever can have feedback: people on a team in use, and whoever runs Cadence. */
async function requireReader(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireAccount(ctx);
  return runsCadence(user) ? user : await requireUser(ctx);
}

/** The feedback, if it's yours to read; otherwise it reads as not there. */
async function requireFeedback(
  ctx: QueryCtx,
  user: Doc<"users">,
  id: Id<"feedback">
): Promise<Doc<"feedback">> {
  const row = await ctx.db.get("feedback", id);
  if (row === null || !canRead(row, user)) {
    throw appError("NOT_FOUND", "That feedback doesn't exist.");
  }
  return row;
}

async function someone(
  ctx: QueryCtx,
  user: Doc<"users">,
  id: Id<"users"> | undefined,
  teamId: Doc<"feedback">["teamId"]
): Promise<Someone> {
  const found = id === undefined ? null : id === user._id ? user : await ctx.db.get("users", id);
  // Whoever ran Cadence stays "Cadence" to the team, also once they no longer do.
  const isOutsider = teamId !== undefined && found?.teamId !== teamId;
  if (found === null || runsCadence(found) || isOutsider) {
    return { isYou: runsCadence(user), person: null };
  }
  const { _id, name, title, isActive } = found;
  return { isYou: _id === user._id, person: { _id, name, title, isActive } };
}

async function toView(ctx: QueryCtx, user: Doc<"users">, row: Doc<"feedback">) {
  const team =
    runsCadence(user) && row.teamId !== undefined ? await ctx.db.get("teams", row.teamId) : null;
  return {
    ...row,
    from: await someone(ctx, user, row.userId, row.teamId),
    to: await Promise.all(
      (row.forUserIds ?? [undefined]).map((id) => someone(ctx, user, id, row.teamId))
    ),
    replies: row.replies ?? 0,
    lastAt: row.lastAt ?? row._creationTime,
    team: team?.name ?? null,
  };
}

/** Anyone on a team: say something isn't working, or what would make it better. */
export const send = mutation({
  args: {
    kind: feedbackKindValidator,
    text: v.string(),
    to: v.union(v.literal("cadence"), v.array(v.id("users"))),
    /** Several people: one conversation they are all in, or (false) a private one with each. */
    together: v.boolean(),
    version: v.string(),
    phone: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await addFeedback(ctx, await requireUser(ctx), args);
    return null;
  },
});

/** Anyone in it: answer it, or ask for more. */
export const reply = mutation({
  args: { feedbackId: v.id("feedback"), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { feedbackId, text }) => {
    const user = await requireReader(ctx);
    await addReply(ctx, user, await requireFeedback(ctx, user, feedbackId), text);
    return null;
  },
});

/** Anyone in it: a reaction, or null to take it back. */
export const react = mutation({
  args: { feedbackId: v.id("feedback"), as: v.union(reactionValidator, v.null()) },
  returns: v.null(),
  handler: async (ctx, { feedbackId, as }) => {
    const user = await requireReader(ctx);
    await setReaction(ctx, user, await requireFeedback(ctx, user, feedbackId), as);
    return null;
  },
});

/** One piece of feedback and what's been written back, oldest first; null if it isn't yours to read. */
export const get = query({
  args: { feedbackId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      feedback: feedbackView,
      replies: v.array(
        v.object({
          _id: v.id("feedbackReplies"),
          _creationTime: v.number(),
          text: v.string(),
          from: someoneValidator,
        })
      ),
    })
  ),
  handler: async (ctx, args) => {
    const user = await requireReader(ctx);
    const id = ctx.db.normalizeId("feedback", args.feedbackId);
    const row = id === null ? null : await ctx.db.get("feedback", id);
    if (row === null || !canRead(row, user)) return null;
    const newest = await ctx.db
      .query("feedbackReplies")
      .withIndex("by_feedbackId", (q) => q.eq("feedbackId", row._id))
      .order("desc")
      .take(REPLIES_SHOWN);
    const writers = new Map<Id<"users">, Someone>();
    for (const { userId } of newest) {
      if (!writers.has(userId)) writers.set(userId, await someone(ctx, user, userId, row.teamId));
    }
    return {
      feedback: await toView(ctx, user, row),
      replies: newest.reverse().map(({ _id, _creationTime, text, userId }) => ({
        _id,
        _creationTime,
        text,
        from: writers.get(userId) ?? { isYou: false, person: null },
      })),
    };
  },
});

/** What was sent to you, or what you sent, the last one written in first, a page at a time. */
export const list = query({
  args: {
    box: v.union(v.literal("received"), v.literal("sent")),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(feedbackView),
  handler: async (ctx, { box, paginationOpts }) => {
    const user = await requireReader(ctx);
    if (box === "received" && !runsCadence(user)) {
      const mine = await ctx.db
        .query("feedbackPeople")
        .withIndex("by_userId_and_lastAt", (q) => q.eq("userId", user._id))
        .order("desc")
        .paginate(paginationOpts);
      const page = [];
      for (const { feedbackId } of mine.page) {
        const row = await ctx.db.get("feedback", feedbackId);
        if (row !== null) page.push(await toView(ctx, user, row));
      }
      return { ...mine, page };
    }
    const feedback = ctx.db.query("feedback");
    const rows =
      box === "sent"
        ? feedback.withIndex("by_userId_and_lastAt", (q) => q.eq("userId", user._id))
        : feedback.withIndex("by_forUserIds_and_lastAt", (q) => q.eq("forUserIds", undefined));
    const result = await rows.order("desc").paginate(paginationOpts);
    const page = [];
    for (const row of result.page) page.push(await toView(ctx, user, row));
    return { ...result, page };
  },
});

async function bookmarkOf(ctx: QueryCtx, user: Doc<"users">) {
  return await ctx.db
    .query("activitySeen")
    .withIndex("by_userId", (q) => q.eq("userId", user._id))
    .unique();
}

/**
 * When you last looked at Feedback (the day you joined, before your first look), and how many have
 * something new since, sent to you or answered, up to `ACTIVITY_LIMITS.unseenCap`.
 */
export const seen = query({
  args: {},
  returns: v.object({ seenAt: v.number(), unseen: v.number() }),
  handler: async (ctx) => {
    const user = await requireReader(ctx);
    const seenAt = (await bookmarkOf(ctx, user))?.feedbackSeenAt ?? user._creationTime;
    const cap = ACTIVITY_LIMITS.unseenCap;
    const received = runsCadence(user)
      ? ctx.db
          .query("feedback")
          .withIndex("by_forUserIds_and_lastAt", (q) =>
            q.eq("forUserIds", undefined).gt("lastAt", seenAt)
          )
      : ctx.db
          .query("feedbackPeople")
          .withIndex("by_userId_and_lastAt", (q) => q.eq("userId", user._id).gt("lastAt", seenAt));
    const moved = [
      ...(await received.take(cap)),
      ...(await ctx.db
        .query("feedback")
        .withIndex("by_userId_and_lastAt", (q) => q.eq("userId", user._id).gt("lastAt", seenAt))
        .take(cap)),
    ];
    const unseen = moved.filter((row) => row.lastBy !== user._id).length;
    return { seenAt, unseen: Math.min(unseen, cap) };
  },
});

/** You've looked at Feedback. A personal bookmark, so it writes no activity entry. */
export const markSeen = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireReader(ctx);
    const now = Date.now();
    const row = await bookmarkOf(ctx, user);
    if (row !== null) await ctx.db.patch("activitySeen", row._id, { feedbackSeenAt: now });
    else {
      await ctx.db.insert("activitySeen", { userId: user._id, seenAt: now, feedbackSeenAt: now });
    }
    return null;
  },
});
