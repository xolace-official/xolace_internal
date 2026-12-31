import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/**
 * Who reviews a code task's code. It can be several people, and any one of them decides (the team's
 * call, 31 Dec 2026). The first is `peerReviewerId`, as before there could be more; the others are
 * `alsoReviewerIds`, each with a `taskReviewers` row too, so a person's reviews can be found.
 */

type Reviewed = Pick<Doc<"tasks">, "peerReviewerId" | "alsoReviewerIds">;

export function reviewersOf(task: Reviewed): Id<"users">[] {
  if (task.peerReviewerId === undefined) return [];
  return [task.peerReviewerId, ...(task.alsoReviewerIds ?? [])];
}

export function isReviewer(task: Reviewed, userId: Id<"users">): boolean {
  return reviewersOf(task).includes(userId);
}

/** Which of these people have left (deactivated, or deleted their account). */
export async function inactiveOf(
  ctx: QueryCtx,
  ids: readonly Id<"users">[]
): Promise<Id<"users">[]> {
  const gone: Id<"users">[] = [];
  for (const id of ids) {
    if ((await ctx.db.get("users", id))?.isActive !== true) gone.push(id);
  }
  return gone;
}

/** Whether anyone reviewing it is still here to do it. */
export async function hasActiveReviewer(ctx: QueryCtx, task: Reviewed): Promise<boolean> {
  for (const id of reviewersOf(task)) {
    if ((await ctx.db.get("users", id))?.isActive === true) return true;
  }
  return false;
}

/** The tasks someone reviews, whatever their status: up to `cap` each as the first and as another. */
export async function loadReviewing(
  ctx: QueryCtx,
  userId: Id<"users">,
  cap: number
): Promise<Doc<"tasks">[]> {
  const tasks = await ctx.db
    .query("tasks")
    .withIndex("by_peerReviewerId_and_status", (q) => q.eq("peerReviewerId", userId))
    .take(cap);
  const rows = await ctx.db
    .query("taskReviewers")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .order("desc")
    .take(cap);
  for (const row of rows) {
    const task = await ctx.db.get("tasks", row.taskId);
    if (task !== null) tasks.push(task);
  }
  return tasks;
}

/** Keeps the lookup rows in step with a task's other reviewers. */
export async function saveOtherReviewers(
  ctx: MutationCtx,
  taskId: Id<"tasks">,
  userIds: readonly Id<"users">[] = []
): Promise<void> {
  const rows = await ctx.db
    .query("taskReviewers")
    .withIndex("by_taskId", (q) => q.eq("taskId", taskId))
    .take(200);
  for (const row of rows) {
    if (!userIds.includes(row.userId)) await ctx.db.delete("taskReviewers", row._id);
  }
  for (const userId of userIds) {
    if (!rows.some((row) => row.userId === userId)) {
      await ctx.db.insert("taskReviewers", { taskId, userId });
    }
  }
}
