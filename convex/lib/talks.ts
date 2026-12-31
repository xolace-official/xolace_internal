import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { logActivity } from "./activity";
import { appError } from "./errors";
import { inTeam, type TeamId } from "./teams";

/**
 * Talks: what the team talked about, point by point, and what became of each point. A point is
 * not done until it's settled: its task was verified, the team decided, or it was dropped with a
 * reason. Shared by convex/talks.ts and the task functions that move a point on.
 */

/** The point, if it's still waiting for someone to do something about it. */
export async function requireOpenPoint(
  ctx: MutationCtx,
  pointId: Id<"talkPoints">,
  teamId: TeamId
): Promise<Doc<"talkPoints">> {
  const point = inTeam(await ctx.db.get("talkPoints", pointId), teamId);
  if (point === null) throw appError("NOT_FOUND", "That point doesn't exist.");
  if (point.status === "task") {
    throw appError("INVALID_ARGUMENT", "There's already a task for this.");
  }
  if (point.status !== "open") {
    throw appError("INVALID_ARGUMENT", "Someone has already dealt with this.");
  }
  return point;
}

/** A point became a task (made by an admin, or proposed by a member), or one for each person. */
export async function linkPointToTask(
  ctx: MutationCtx,
  pointId: Id<"talkPoints">,
  taskIds: [Id<"tasks">, ...Id<"tasks">[]],
  actor: Doc<"users">
): Promise<void> {
  const point = await requireOpenPoint(ctx, pointId, actor.teamId);
  const [taskId] = taskIds;
  await ctx.db.patch("talkPoints", pointId, {
    status: "task",
    taskId,
    ...(taskIds.length > 1 ? { taskIds, copiesDone: 0 } : {}),
  });
  if (taskIds.length > 1) await markCopies(ctx, pointId, taskIds);
  await logActivity(ctx, {
    teamId: actor.teamId,
    actorId: actor._id,
    entityType: "talk",
    entityId: point.talkId,
    taskId,
    action: "talk.point_task",
    before: { status: point.status },
    after: { status: "task", text: point.text },
  });
}

/** Each of a point's tasks knows it, so being verified can be counted on the point. */
async function markCopies(
  ctx: MutationCtx,
  talkPointId: Id<"talkPoints">,
  taskIds: readonly Id<"tasks">[]
): Promise<void> {
  for (const taskId of taskIds) await ctx.db.patch("tasks", taskId, { talkPointId });
}

/** An idea made from a point was approved for several people: the point now waits for them all. */
export async function sharePointsOfTask(
  ctx: MutationCtx,
  taskIds: [Id<"tasks">, ...Id<"tasks">[]]
): Promise<void> {
  const points = await ctx.db
    .query("talkPoints")
    .withIndex("by_taskId", (q) => q.eq("taskId", taskIds[0]))
    .take(50);
  for (const point of points) {
    await ctx.db.patch("talkPoints", point._id, { taskIds, copiesDone: 0 });
    await markCopies(ctx, point._id, taskIds);
  }
}

/** One of a point's tasks that isn't done yet, other than this one. */
async function nextUnfinished(
  ctx: MutationCtx,
  point: Doc<"talkPoints">,
  taskId: Id<"tasks">
): Promise<Id<"tasks"> | null> {
  for (const id of point.taskIds ?? []) {
    if (id === taskId) continue;
    const task = await ctx.db.get("tasks", id);
    if (task !== null && task.status !== "verified") return id;
  }
  return null;
}

/**
 * What happened to a task happens to the points it came from: verified, they're done; its
 * proposal declined (or the task gone), they're open again, so they aren't lost with it. A point
 * with a task for each person is done once they all are: until then it moves on to one that isn't
 * (so `taskId` always finds a point whose last task was just verified). Part of that change, which is what the activity log records.
 */
export async function movePointsOfTask(
  ctx: MutationCtx,
  taskId: Id<"tasks">,
  to: "done" | "open"
): Promise<void> {
  const sharedId = to === "done" ? (await ctx.db.get("tasks", taskId))?.talkPointId : undefined;
  const shared = sharedId === undefined ? null : await ctx.db.get("talkPoints", sharedId);
  if (shared?.copiesDone !== undefined) {
    await ctx.db.patch("talkPoints", shared._id, { copiesDone: shared.copiesDone + 1 });
  }
  const points = await ctx.db
    .query("talkPoints")
    .withIndex("by_taskId", (q) => q.eq("taskId", taskId))
    .take(50);
  for (const point of points) {
    if (point.status !== "task") continue;
    const next = to === "done" ? await nextUnfinished(ctx, point, taskId) : null;
    if (next !== null) {
      await ctx.db.patch("talkPoints", point._id, { taskId: next });
      continue;
    }
    await ctx.db.patch(
      "talkPoints",
      point._id,
      to === "done"
        ? { status: "done", settledAt: Date.now() }
        : { status: "open", taskId: undefined, taskIds: undefined, copiesDone: undefined }
    );
  }
}
