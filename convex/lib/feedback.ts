import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { logActivity } from "./activity";
import { requireAssignableUser } from "./auth";
import { MAX_FEEDBACK_PEOPLE, PROFILE_LIMITS } from "./constants";
import { appError } from "./errors";
import { clip, firstName, queuePush } from "./push";
import { cleanText } from "./tasks";
import { runsCadence } from "./teams";
import type { FeedbackKind, Reaction } from "./validators";

/** The log's name for each kind. They count towards Feedback's red dot, not the bell's. */
const SENT: Record<FeedbackKind, string> = {
  problem: "user.problem_reported",
  suggestion: "user.suggestion_sent",
};
const REPLIED = "user.feedback_replied";
const REACTED = "user.feedback_reacted";
export const FEEDBACK_ACTIONS: readonly string[] = [...Object.values(SENT), REPLIED, REACTED];

/** Only the people in it: whoever sent it, and whoever it's for (unset: who runs Cadence). */
export function canRead(row: Doc<"feedback">, user: Doc<"users">): boolean {
  if (row.userId === user._id) return true;
  return row.forUserIds?.includes(user._id) ?? runsCadence(user);
}

/** Everyone else in it (whoever runs Cadence isn't named). */
const othersIn = (row: Doc<"feedback">, user: Doc<"users">): Id<"users">[] =>
  [row.userId, ...(row.forUserIds ?? [])].filter((id) => id !== user._id);

const feedbackUrl = (id: Id<"feedback">): string => `/feedback/${id}`;

/** The entry for something done in it, which nobody but those in it sees (convex/activity.ts). */
async function log(
  ctx: MutationCtx,
  user: Doc<"users">,
  row: Doc<"feedback">,
  action: string,
  after: Record<string, string>
): Promise<void> {
  await logActivity(ctx, {
    teamId: row.teamId,
    actorId: user._id,
    entityType: "user",
    entityId: row.userId,
    action,
    after: { ...after, onlyFor: Object.fromEntries(othersIn(row, user).map((id) => [id, true])) },
  });
}

/**
 * Keeps what someone wrote and tells whoever it's for. (Who runs Cadence sees it in their app.)
 * Several people get it `together` (one conversation they are all in), or each on their own: a
 * piece of feedback each, and nothing in it says who else was asked.
 */
export async function addFeedback(
  ctx: MutationCtx,
  user: Doc<"users">,
  args: {
    kind: FeedbackKind;
    text: string;
    version: string;
    phone: string;
    to: readonly Id<"users">[] | "cadence";
    together?: boolean;
  }
): Promise<void> {
  const { kind, to } = args;
  const text = cleanText(args.text, kind === "problem" ? "What went wrong" : "Your suggestion", {
    required: true,
    max: PROFILE_LIMITS.problem,
  });
  const from = { version: clip(args.version, 40), phone: clip(args.phone, 40) };
  if (to === "cadence") {
    await addOne(ctx, user, { kind, text, ...from }, undefined);
    return;
  }
  const people = [...new Set(to)];
  if (people.length === 0) throw appError("INVALID_ARGUMENT", "Choose who it's for.");
  if (people.length > MAX_FEEDBACK_PEOPLE) {
    throw appError("INVALID_ARGUMENT", `Choose up to ${MAX_FEEDBACK_PEOPLE} people.`);
  }
  if (people.includes(user._id)) throw appError("INVALID_ARGUMENT", "Choose someone else.");
  for (const id of people) await requireAssignableUser(ctx, id, user.teamId);
  for (const forUserIds of args.together === true ? [people] : people.map((id) => [id])) {
    await addOne(ctx, user, { kind, text, ...from }, forUserIds);
  }
}

async function addOne(
  ctx: MutationCtx,
  user: Doc<"users">,
  words: { kind: FeedbackKind; text: string; version: string; phone: string },
  forUserIds: Id<"users">[] | undefined
): Promise<void> {
  const { kind, text, version, phone } = words;
  const last = { lastAt: Date.now(), lastBy: user._id };
  const feedbackId = await ctx.db.insert("feedback", {
    teamId: user.teamId,
    userId: user._id,
    forUserIds,
    ...words,
    replies: 0,
    ...last,
  });
  for (const userId of forUserIds ?? []) {
    await ctx.db.insert("feedbackPeople", { teamId: user.teamId, feedbackId, userId, ...last });
  }
  const row = await ctx.db.get("feedback", feedbackId);
  if (row === null) return;
  await log(ctx, user, row, SENT[kind], { text, version, phone });
  await queuePush(ctx, forUserIds ?? [], {
    kind: "to_check",
    title: `Feedback from ${firstName(user)}`,
    body: clip(text, 120),
    url: feedbackUrl(feedbackId),
  });
}

/** Writes back under a piece of feedback, and tells everyone else in it. */
export async function addReply(
  ctx: MutationCtx,
  user: Doc<"users">,
  row: Doc<"feedback">,
  words: string
): Promise<void> {
  const text = cleanText(words, "Your reply", { required: true, max: PROFILE_LIMITS.problem });
  await ctx.db.insert("feedbackReplies", {
    teamId: row.teamId,
    feedbackId: row._id,
    userId: user._id,
    text,
  });
  const last = { lastAt: Date.now(), lastBy: user._id };
  await ctx.db.patch("feedback", row._id, { replies: (row.replies ?? 0) + 1, ...last });
  const people = await ctx.db
    .query("feedbackPeople")
    .withIndex("by_feedbackId", (q) => q.eq("feedbackId", row._id))
    .take(MAX_FEEDBACK_PEOPLE);
  for (const person of people) await ctx.db.patch("feedbackPeople", person._id, last);
  await log(ctx, user, row, REPLIED, { text });
  await queuePush(ctx, othersIn(row, user), {
    kind: "to_check",
    title: `${runsCadence(user) ? "Cadence" : firstName(user)} replied`,
    body: clip(text, 120),
    url: feedbackUrl(row._id),
  });
}

/** Your one reaction to it: a new one takes the last one's place, null takes it away. */
export async function setReaction(
  ctx: MutationCtx,
  user: Doc<"users">,
  row: Doc<"feedback">,
  as: Reaction | null
): Promise<void> {
  const all = row.reactions ?? [];
  if ((all.find((reaction) => reaction.userId === user._id)?.as ?? null) === as) return;
  const others = all.filter((reaction) => reaction.userId !== user._id);
  await ctx.db.patch("feedback", row._id, {
    reactions: as === null ? others : [...others, { userId: user._id, as }],
  });
  await log(ctx, user, row, REACTED, { as: as ?? "" });
}
