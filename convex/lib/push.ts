import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { reviewersOf } from "./reviewers";
import { formatDeadline } from "./dates";
import type { PushKind } from "./validators";

/**
 * Pushes (Phase 7): a banner on a person's phone for the moments the team chose (CLAUDE.md →
 * Phase 7 decisions). A mutation queues them with `queuePush` once its change is made; an action
 * (convex/push.ts → send) delivers them through Expo's push service after the mutation commits,
 * so a change that fails sends nothing. Only active people with a phone registered get one, never
 * the person who caused it, and never a kind they turned off (`users.mutedPushes`).
 */

export type PushMessage = {
  /** Which switch in Settings → Notifications turns it off. */
  kind: PushKind;
  title: string;
  body: string;
  /** Where tapping it goes in the app, e.g. "/tasks/<id>". */
  url?: string;
};

/** Expo push tokens look like ExponentPushToken[xxxx] (or ExpoPushToken[xxxx]). */
export function isExpoPushToken(token: string): boolean {
  return token.length <= 200 && /^Expo(nent)?PushToken\[[^\]\s]+\]$/.test(token);
}

/** Queues `message` for each recipient (duplicates, undefined and `except` left out). */
export async function queuePush(
  ctx: MutationCtx,
  recipients: Iterable<Id<"users"> | Doc<"users"> | undefined | null>,
  { kind, ...message }: PushMessage,
  { except }: { except?: Id<"users"> } = {}
): Promise<void> {
  const ids = new Set<Id<"users">>();
  for (const recipient of recipients) {
    if (recipient === undefined || recipient === null) continue;
    const id = typeof recipient === "string" ? recipient : recipient._id;
    if (id !== except) ids.add(id);
  }
  const messages = [];
  for (const id of ids) {
    const user = await ctx.db.get("users", id);
    if (user === null || !user.isActive || user.pushToken === undefined) continue;
    if (user.mutedPushes?.includes(kind) === true) continue;
    messages.push({ to: user.pushToken, ...message });
  }
  if (messages.length === 0) return;
  await ctx.scheduler.runAfter(0, internal.push.send, { messages });
}

/** "Payments API spike" → at most `max` characters, for a push's short lines. */
export function clip(text: string, max = 80): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

/** The first name, for "Kofi asked…". */
export function firstName(user: { name: string } | null | undefined, fallback = "Someone"): string {
  const name = user?.name.trim() ?? "";
  return name === "" ? fallback : (name.split(/\s+/)[0] ?? fallback);
}

/** The app route that opens a task. */
export function taskUrl(taskId: Id<"tasks">): string {
  return `/tasks/${taskId}`;
}

/**
 * The same task made for several people at once: each hears about their own, and a code reviewer
 * once however many they review. `heard`: an owner who was already told (their idea was approved).
 */
export async function pushNewCopies(
  ctx: MutationCtx,
  tasks: Parameters<typeof pushNewPeople>[1][],
  { actorId, heard }: { actorId: Id<"users">; heard?: Id<"users"> }
): Promise<void> {
  const byReviewer = new Map<Id<"users">, typeof tasks>();
  for (const task of tasks) {
    await pushNewPeople(
      ctx,
      { ...task, peerReviewerId: undefined, alsoReviewerIds: undefined },
      { actorId, was: { ownerId: heard, peerReviewerId: undefined } }
    );
    for (const id of reviewersOf(task)) {
      byReviewer.set(id, [...(byReviewer.get(id) ?? []), task]);
    }
  }
  for (const [reviewerId, reviewing] of byReviewer) {
    const [task] = reviewing;
    if (reviewing.length === 1) {
      const was = { ownerId: task.ownerId, peerReviewerId: undefined };
      const theirs = { ...task, peerReviewerId: reviewerId, alsoReviewerIds: undefined };
      await pushNewPeople(ctx, theirs, { actorId, was });
      continue;
    }
    await queuePush(
      ctx,
      [reviewerId],
      {
        kind: "tasks",
        title: `You're reviewing ${reviewing.length} tasks`,
        body: `${clip(task.title)}: you'll review the code of ${reviewing.length} people before it's submitted.`,
        url: taskUrl(task._id),
      },
      { except: actorId }
    );
  }
}

/**
 * A task's new people: its owner ("New task for you") and its peer reviewer ("You're reviewing a
 * task"), when a task is created or approved, or an edit gives it someone new. Not the admin who
 * did it. Each is sent only for who is new (`was` holds who it had before, if anyone).
 */
export async function pushNewPeople(
  ctx: MutationCtx,
  task: Pick<
    Doc<"tasks">,
    "_id" | "title" | "deadline" | "ownerId" | "peerReviewerId" | "alsoReviewerIds"
  >,
  {
    actorId,
    was,
  }: {
    actorId: Id<"users">;
    was?: Pick<Doc<"tasks">, "ownerId" | "peerReviewerId" | "alsoReviewerIds">;
  }
): Promise<void> {
  const url = taskUrl(task._id);
  if (task.ownerId !== undefined && task.ownerId !== was?.ownerId) {
    await queuePush(
      ctx,
      [task.ownerId],
      {
        kind: "tasks",
        title: "New task for you",
        body: `${clip(task.title)}${task.deadline !== undefined ? ` · due ${formatDeadline(task.deadline)}` : ""}`,
        url,
      },
      { except: actorId }
    );
  }
  const before = was === undefined ? [] : reviewersOf(was);
  const newReviewers = reviewersOf(task).filter((id) => !before.includes(id));
  if (newReviewers.length > 0) {
    const owner = task.ownerId !== undefined ? await ctx.db.get("users", task.ownerId) : null;
    await queuePush(
      ctx,
      newReviewers,
      {
        kind: "tasks",
        title: "You're reviewing a task",
        body: `${clip(task.title)}: you'll review ${firstName(owner, "the owner")}'s code before it's submitted.`,
        url,
      },
      { except: actorId }
    );
  }
}
