import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { logActivity } from "./lib/activity";
import { requireAssignableUser, requireUser } from "./lib/auth";
import { TALK_LIMITS } from "./lib/constants";
import { endOfDayGmt, toDateOnly } from "./lib/dates";
import { appError } from "./lib/errors";
import { clip, firstName, queuePush } from "./lib/push";
import { requireOpenPoint } from "./lib/talks";
import { cleanText } from "./lib/tasks";
import { isPointDone, NOT_DONE_STATUSES } from "./lib/validators";
import { loadUserDirectory, userSummaryValidator, type UserDirectory } from "./lib/views";
import schema from "./schema";
import { inTeam, type TeamId } from "./lib/teams";

/**
 * Talks: a meeting or a chat, written down as the points talked about, each for one person or for
 * everyone. Everyone sees every talk, and anyone can write one down or settle a point. A point
 * that isn't done stays on the list, and can be brought up again in a later talk (`talkMentions`
 * holds every talk a point was in). Nothing is deleted: a point is dropped with a reason.
 */

const pointViewValidator = schema.doc("talkPoints").extend({
  /** Who it's for; null for everyone. */
  forUser: v.union(userSummaryValidator, v.null()),
  settler: v.union(userSummaryValidator, v.null()),
  task: v.union(
    schema
      .doc("tasks")
      .pick("_id", "title", "status", "progress", "deadline")
      .extend({
        owner: v.union(userSummaryValidator, v.null()),
      }),
    v.null()
  ),
  /** Made a task for several people: how many of them are done. */
  shared: v.union(v.object({ done: v.number(), total: v.number() }), v.null()),
});

async function toPointView(ctx: QueryCtx, point: Doc<"talkPoints">, directory: UserDirectory) {
  const person = (id: Id<"users"> | undefined) =>
    id === undefined ? null : (directory.get(id) ?? null);
  const task = point.taskId === undefined ? null : await ctx.db.get("tasks", point.taskId);
  const total = point.taskIds?.length ?? 0;
  return {
    ...point,
    forUser: person(point.forUserId),
    settler: person(point.settledBy),
    task:
      task === null
        ? null
        : {
            _id: task._id,
            title: task.title,
            status: task.status,
            progress: task.progress,
            deadline: task.deadline,
            owner: person(task.ownerId),
          },
    shared: total === 0 ? null : { done: point.copiesDone ?? (await countDone(ctx, point)), total },
  };
}

/** For a point from before `copiesDone` was kept: its tasks, one by one. */
async function countDone(ctx: QueryCtx, point: Doc<"talkPoints">): Promise<number> {
  const copies = await Promise.all((point.taskIds ?? []).map((id) => ctx.db.get("tasks", id)));
  return copies.filter((copy) => copy?.status === "verified").length;
}

/** The points talked about in one talk: its own, and any brought up again. */
async function pointsOf(ctx: QueryCtx, talkId: Id<"talks">): Promise<Doc<"talkPoints">[]> {
  const mentions = await ctx.db
    .query("talkMentions")
    .withIndex("by_talkId", (q) => q.eq("talkId", talkId))
    .take(TALK_LIMITS.pointsPerTalk);
  const points = [];
  for (const { pointId } of mentions) {
    const point = await ctx.db.get("talkPoints", pointId);
    if (point !== null) points.push(point);
  }
  return points;
}

/** The Talks tab: every point not done yet, oldest first, and the newest talks. */
export const home = query({
  args: {},
  returns: v.object({
    points: v.array(pointViewValidator),
    talks: v.array(schema.doc("talks").extend({ total: v.number(), done: v.number() })),
  }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const directory = await loadUserDirectory(ctx, user.teamId);
    const waiting = [];
    for (const status of NOT_DONE_STATUSES) {
      waiting.push(
        ...(await ctx.db
          .query("talkPoints")
          .withIndex("by_teamId_and_status_and_firstDate", (q) =>
            q.eq("teamId", user.teamId).eq("status", status)
          )
          .take(TALK_LIMITS.notDone))
      );
    }
    waiting.sort(
      (a, b) => a.firstDate.localeCompare(b.firstDate) || a._creationTime - b._creationTime
    );
    const talks = [];
    for (const talk of await ctx.db
      .query("talks")
      .withIndex("by_teamId_and_date", (q) => q.eq("teamId", user.teamId))
      .order("desc")
      .take(TALK_LIMITS.recentTalks)) {
      const points = await pointsOf(ctx, talk._id);
      talks.push({
        ...talk,
        total: points.length,
        done: points.filter((point) => isPointDone(point.status)).length,
      });
    }
    return {
      points: await Promise.all(waiting.map((point) => toPointView(ctx, point, directory))),
      talks,
    };
  },
});

/** One talk and its points. Takes a string: the id comes from a link. */
export const get = query({
  args: { talkId: v.string() },
  returns: v.union(
    v.object({
      talk: schema.doc("talks"),
      author: v.union(userSummaryValidator, v.null()),
      points: v.array(pointViewValidator),
    }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const talkId = ctx.db.normalizeId("talks", args.talkId);
    const talk = talkId === null ? null : inTeam(await ctx.db.get("talks", talkId), user.teamId);
    if (talk === null) return null;
    const directory = await loadUserDirectory(ctx, user.teamId);
    const points = await pointsOf(ctx, talk._id);
    return {
      talk,
      author: directory.get(talk.createdBy) ?? null,
      points: await Promise.all(points.map((point) => toPointView(ctx, point, directory))),
    };
  },
});

const newPointValidator = v.object({ text: v.string(), forUserId: v.optional(v.id("users")) });
type NewPoint = { text: string; forUserId?: Id<"users"> };

async function cleanPoint(ctx: QueryCtx, point: NewPoint, teamId: TeamId): Promise<NewPoint> {
  const text = cleanText(point.text, "What you talked about", {
    required: true,
    max: TALK_LIMITS.point,
  });
  if (point.forUserId !== undefined) await requireAssignableUser(ctx, point.forUserId, teamId);
  return { text, forUserId: point.forUserId };
}

async function insertPoint(
  ctx: MutationCtx,
  talk: Pick<Doc<"talks">, "_id" | "date">,
  point: NewPoint,
  author: Doc<"users">
): Promise<Id<"talkPoints">> {
  const pointId = await ctx.db.insert("talkPoints", {
    teamId: author.teamId,
    talkId: talk._id,
    firstDate: talk.date,
    text: point.text,
    forUserId: point.forUserId,
    createdBy: author._id,
    status: "open",
    timesTalked: 1,
  });
  await ctx.db.insert("talkMentions", { talkId: talk._id, pointId });
  return pointId;
}

/** Tells the people named in a talk what is for them (one push each). */
async function pushPoints(
  ctx: MutationCtx,
  author: Doc<"users">,
  talk: { _id: Id<"talks">; title: string },
  points: NewPoint[]
): Promise<void> {
  const byPerson = new Map<Id<"users">, string[]>();
  for (const { forUserId, text } of points) {
    if (forUserId === undefined) continue;
    byPerson.set(forUserId, [...(byPerson.get(forUserId) ?? []), text]);
  }
  for (const [userId, texts] of byPerson) {
    await queuePush(
      ctx,
      [userId],
      {
        kind: "talks",
        title: `For you, from ${clip(talk.title, 40)}`,
        body:
          texts.length === 1
            ? clip(texts[0], 120)
            : `${firstName(author)} wrote down ${texts.length} things for you.`,
        url: `/talks/${talk._id}`,
      },
      { except: author._id }
    );
  }
}

/** Anyone: write down a talk, with its new points and any older ones talked about again. */
export const create = mutation({
  args: {
    title: v.string(),
    date: v.string(), // "YYYY-MM-DD", today or earlier
    points: v.array(newPointValidator),
    again: v.array(v.id("talkPoints")),
  },
  returns: v.id("talks"),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const title = cleanText(args.title, "What it was", { required: true, max: TALK_LIMITS.title });
    if (endOfDayGmt(args.date) === null) throw appError("INVALID_ARGUMENT", "Pick a valid date.");
    if (args.date > toDateOnly(Date.now())) {
      throw appError("INVALID_ARGUMENT", "Pick today or an earlier day.");
    }
    const again = [...new Set(args.again)];
    const count = args.points.length + again.length;
    if (count === 0) throw appError("INVALID_ARGUMENT", "Add at least one thing you talked about.");
    if (count > TALK_LIMITS.pointsPerTalk) {
      throw appError(
        "INVALID_ARGUMENT",
        `A talk holds up to ${TALK_LIMITS.pointsPerTalk} things. Write down the rest as another talk.`
      );
    }
    const points = [];
    for (const point of args.points) points.push(await cleanPoint(ctx, point, user.teamId));

    const talkId = await ctx.db.insert("talks", {
      teamId: user.teamId,
      title,
      date: args.date,
      createdBy: user._id,
    });
    for (const point of points) {
      await insertPoint(ctx, { _id: talkId, date: args.date }, point, user);
    }
    for (const pointId of again) {
      const point = inTeam(await ctx.db.get("talkPoints", pointId), user.teamId);
      if (point === null) throw appError("NOT_FOUND", "That point doesn't exist.");
      if (isPointDone(point.status)) {
        throw appError("INVALID_ARGUMENT", `"${clip(point.text, 60)}" is already done.`);
      }
      await ctx.db.insert("talkMentions", { talkId, pointId });
      await ctx.db.patch("talkPoints", pointId, {
        timesTalked: point.timesTalked + 1,
        // Written down late, an older talk can turn out to be where it first came up.
        firstDate: args.date < point.firstDate ? args.date : point.firstDate,
      });
    }
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "talk",
      entityId: talkId,
      action: "talk.created",
      after: { title, date: args.date, points: points.map((p) => p.text), again },
    });
    await pushPoints(ctx, user, { _id: talkId, title }, points);
    return talkId;
  },
});

/** Anyone: add something forgotten to a talk already written down. */
export const addPoint = mutation({
  args: { talkId: v.id("talks"), point: newPointValidator },
  returns: v.id("talkPoints"),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const talk = inTeam(await ctx.db.get("talks", args.talkId), user.teamId);
    if (talk === null) throw appError("NOT_FOUND", "That talk doesn't exist.");
    const point = await cleanPoint(ctx, args.point, user.teamId);
    const mentions = await ctx.db
      .query("talkMentions")
      .withIndex("by_talkId", (q) => q.eq("talkId", talk._id))
      .take(TALK_LIMITS.pointsPerTalk);
    if (mentions.length >= TALK_LIMITS.pointsPerTalk) {
      throw appError("INVALID_ARGUMENT", "This talk is full. Write it down as another talk.");
    }
    const pointId = await insertPoint(ctx, talk, point, user);
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "talk",
      entityId: talk._id,
      action: "talk.point_added",
      after: { title: talk.title, ...point },
    });
    await pushPoints(ctx, user, talk, [point]);
    return pointId;
  },
});

/** Anyone: settle a point without a task: what was decided, or why it's dropped. */
export const settle = mutation({
  args: {
    pointId: v.id("talkPoints"),
    as: v.union(v.literal("decided"), v.literal("dropped")),
    note: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const point = await requireOpenPoint(ctx, args.pointId, user.teamId);
    const note = cleanText(args.note, args.as === "decided" ? "What you decided" : "The reason", {
      required: true,
      max: TALK_LIMITS.note,
    });
    await ctx.db.patch("talkPoints", point._id, {
      status: args.as,
      note,
      settledBy: user._id,
      settledAt: Date.now(),
    });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "talk",
      entityId: point.talkId,
      action: `talk.point_${args.as}`,
      before: { status: point.status },
      after: { status: args.as, text: point.text, note },
    });
    return null;
  },
});

/** Anyone: a decided or dropped point turns out not to be done after all. */
export const reopen = mutation({
  args: { pointId: v.id("talkPoints") },
  returns: v.null(),
  handler: async (ctx, { pointId }) => {
    const user = await requireUser(ctx);
    const point = inTeam(await ctx.db.get("talkPoints", pointId), user.teamId);
    if (point === null) throw appError("NOT_FOUND", "That point doesn't exist.");
    if (point.status !== "decided" && point.status !== "dropped") {
      throw appError("INVALID_ARGUMENT", "Only something decided or dropped can be brought back.");
    }
    await ctx.db.patch("talkPoints", pointId, {
      status: "open",
      note: undefined,
      settledBy: undefined,
      settledAt: undefined,
    });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "talk",
      entityId: point.talkId,
      action: "talk.point_reopened",
      before: { status: point.status, note: point.note },
      after: { status: "open", text: point.text },
    });
    return null;
  },
});
