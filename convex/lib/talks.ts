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

/** A point became a task (made by an admin, or proposed by a member). */
export async function linkPointToTask(
  ctx: MutationCtx,
  pointId: Id<"talkPoints">,
  taskId: Id<"tasks">,
  actor: Doc<"users">
): Promise<void> {
  const point = await requireOpenPoint(ctx, pointId, actor.teamId);
  await ctx.db.patch("talkPoints", pointId, { status: "task", taskId });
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

/**
 * What happened to a task happens to the points it came from: verified, they're done; its
 * proposal declined (or the task gone), they're open again, so they aren't lost with it. Part of
 * that change, which is what the activity log records.
 */
export async function movePointsOfTask(
  ctx: MutationCtx,
  taskId: Id<"tasks">,
  to: "done" | "open"
): Promise<void> {
  const points = await ctx.db
    .query("talkPoints")
    .withIndex("by_taskId", (q) => q.eq("taskId", taskId))
    .take(50);
  for (const point of points) {
    if (point.status !== "task") continue;
    await ctx.db.patch(
      "talkPoints",
      point._id,
      to === "done"
        ? { status: "done", settledAt: Date.now() }
        : { status: "open", taskId: undefined }
    );
  }
}
