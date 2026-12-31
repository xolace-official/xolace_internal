import { v, type Infer } from "convex/values";

/**
 * Shared validators for enum-like fields. The schema and every function that
 * accepts one of these values import them from here, so a value is defined once.
 * Values are snake_case; the app maps them to display labels (src/constants/labels.ts).
 */

export const roleValidator = v.union(v.literal("admin"), v.literal("member"));
export type Role = Infer<typeof roleValidator>;

const accessLevels = {
  work: v.union(v.literal("see"), v.literal("do"), v.literal("edit")),
  people: v.union(v.literal("see"), v.literal("invite"), v.literal("manage")),
  logs: v.union(v.literal("none"), v.literal("see")),
  checks: v.union(v.literal("see"), v.literal("check"), v.literal("time")),
  rules: v.union(v.literal("see"), v.literal("edit")),
};
/** Someone's level in every part of Cadence (lib/access.ts). */
export const accessValidator = v.object(accessLevels);
/** Only some parts: what was set by hand, over what their role gives. */
export const someAccessValidator = accessValidator.partial();

export const featureStatusValidator = v.union(
  v.literal("planned"),
  v.literal("in_progress"),
  v.literal("internal_testing"),
  v.literal("shipped")
);
export type FeatureStatus = Infer<typeof featureStatusValidator>;

export const taskStatusValidator = v.union(
  v.literal("proposed"),
  v.literal("declined"), // a proposal the admin turned down; never on the board
  v.literal("todo"),
  v.literal("in_progress"),
  v.literal("blocked"),
  v.literal("in_peer_review"),
  v.literal("submitted"),
  v.literal("verified"),
  v.literal("changes_requested")
);
export type TaskStatus = Infer<typeof taskStatusValidator>;

/** Statuses of tasks that are live on the board (everything except proposals). */
export const LIVE_TASK_STATUSES = [
  "todo",
  "in_progress",
  "blocked",
  "in_peer_review",
  "submitted",
  "verified",
  "changes_requested",
] as const satisfies readonly TaskStatus[];

export const liveTaskStatusValidator = v.union(
  v.literal("todo"),
  v.literal("in_progress"),
  v.literal("blocked"),
  v.literal("in_peer_review"),
  v.literal("submitted"),
  v.literal("verified"),
  v.literal("changes_requested")
);
export type LiveTaskStatus = Infer<typeof liveTaskStatusValidator>;

/**
 * Once a task is with its peer reviewer or verifier, or done, its plan (owner, reviewer,
 * deadline, criteria…) is fixed, so a review is never judged against a moving target. Shared
 * with the app, which hides Edit task on these.
 */
export const PLAN_LOCKED_STATUSES = [
  "in_peer_review",
  "submitted",
  "verified",
] as const satisfies readonly TaskStatus[];

export function isPlanLocked(status: TaskStatus): boolean {
  return (PLAN_LOCKED_STATUSES as readonly TaskStatus[]).includes(status);
}

/**
 * The statuses an owner moves their own task between while working on it. The review statuses
 * (in peer review, submitted, verified, changes requested) are set by those steps (Phase 6).
 */
export const OWNER_STATUSES = [
  "todo",
  "in_progress",
  "blocked",
] as const satisfies readonly TaskStatus[];

export const ownerStatusValidator = v.union(
  v.literal("todo"),
  v.literal("in_progress"),
  v.literal("blocked")
);
export type OwnerStatus = Infer<typeof ownerStatusValidator>;

/**
 * While a task is in one of these it's in its owner's hands: they post updates on it and can
 * ask for more time. (Sent back with changes requested, it's theirs again.) Shared with the app.
 */
export const OWNER_WORKING_STATUSES = [
  ...OWNER_STATUSES,
  "changes_requested",
] as const satisfies readonly TaskStatus[];

export function isOwnerWorking(status: TaskStatus): boolean {
  return (OWNER_WORKING_STATUSES as readonly TaskStatus[]).includes(status);
}

/** What kind of work a task is. Code tasks need a peer reviewer. */
export const taskKindValidator = v.union(
  v.literal("code"),
  v.literal("design"),
  v.literal("content"),
  v.literal("operations"),
  v.literal("other")
);
export type TaskKind = Infer<typeof taskKindValidator>;

export const taskPriorityValidator = v.union(
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("urgent")
);
export type TaskPriority = Infer<typeof taskPriorityValidator>;

export const extensionTypeValidator = v.union(v.literal("scope_change"), v.literal("other"));
export type ExtensionType = Infer<typeof extensionTypeValidator>;

export const extensionStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  // Taken back by whoever asked, or closed when the task moved to a new owner.
  v.literal("withdrawn")
);
export type ExtensionStatus = Infer<typeof extensionStatusValidator>;

export const verificationStageValidator = v.union(
  v.literal("peer_review"),
  v.literal("verification")
);
export type VerificationStage = Infer<typeof verificationStageValidator>;

export const verificationDecisionValidator = v.union(
  v.literal("approved"),
  v.literal("changes_requested")
);
export type VerificationDecision = Infer<typeof verificationDecisionValidator>;

/**
 * What became of a point from a talk: nothing yet; a task (made or proposed, not verified); done
 * (its task was verified); decided or dropped, with a note (convex/talks.ts).
 */
export const talkPointStatusValidator = v.union(
  v.literal("open"),
  v.literal("task"),
  v.literal("done"),
  v.literal("decided"),
  v.literal("dropped")
);
export type TalkPointStatus = Infer<typeof talkPointStatusValidator>;

/** Statuses of a point nobody may forget yet. */
export const NOT_DONE_STATUSES = ["open", "task"] as const satisfies readonly TalkPointStatus[];

export function isPointDone(status: TalkPointStatus): boolean {
  return status !== "open" && status !== "task";
}

/**
 * The kinds of notification a person can turn off (Settings → Notifications): what happens to
 * their own tasks and ideas; work, requests and ideas waiting for their answer; something from a
 * talk for them; the morning summary; and the evening nudge about today's log.
 */
export const pushKindValidator = v.union(
  v.literal("tasks"),
  v.literal("to_check"),
  v.literal("talks"),
  v.literal("chats"),
  v.literal("summary"),
  v.literal("log_reminder")
);
export type PushKind = Infer<typeof pushKindValidator>;

/** Something done in a group rather than written: its first line, people added or taken out, or someone leaving. */
export const chatEventValidator = v.object({
  did: v.union(v.literal("made"), v.literal("added"), v.literal("removed"), v.literal("left")),
  people: v.array(v.id("users")),
});

export type ChatEvent = Infer<typeof chatEventValidator>;

/** What someone sends to Feedback: something isn't working, or could be better. */
export const feedbackKindValidator = v.union(v.literal("problem"), v.literal("suggestion"));
export type FeedbackKind = Infer<typeof feedbackKindValidator>;

/** A quick answer to a piece of feedback, without words. */
export const REACTIONS = ["like", "love", "thanks", "seen", "done"] as const;
export const reactionValidator = v.union(...REACTIONS.map((name) => v.literal(name)));
export type Reaction = (typeof REACTIONS)[number];

/**
 * Where a team is: its head is still setting it up, in use, stopped for now by the super admin, or
 * closing (stopped, and erased for good once `closesAt` passes). Only an active team can be used.
 */
export const teamStatusValidator = v.union(
  v.literal("setup"),
  v.literal("active"),
  v.literal("paused"),
  v.literal("closing")
);
export type TeamStatus = Infer<typeof teamStatusValidator>;

export const activityEntityTypeValidator = v.union(
  v.literal("user"),
  v.literal("invite"),
  v.literal("setting"),
  v.literal("team"),
  v.literal("feature"),
  v.literal("task"),
  v.literal("extensionRequest"),
  v.literal("verification"),
  v.literal("dailyLog"),
  v.literal("comment"),
  v.literal("talk"),
  v.literal("chat")
);
export type ActivityEntityType = Infer<typeof activityEntityTypeValidator>;

/**
 * A setting that points at a user. `email` is always present so a setting can
 * name someone before they sign up; `userId` is filled in when they do.
 */
export const userRefValidator = v.object({
  email: v.string(),
  userId: v.optional(v.id("users")),
});
export type UserRef = Infer<typeof userRefValidator>;

export const settingValueValidator = v.union(
  v.string(),
  v.number(),
  v.boolean(),
  v.null(),
  userRefValidator
);
export type SettingValue = Infer<typeof settingValueValidator>;

export const settingKeyValidator = v.union(
  v.literal("adminTaskReviewer"),
  v.literal("morningDigestTime"),
  v.literal("dailyLogReminderTime"),
  v.literal("timeZone"),
  v.literal("extensionLateWindowHours")
);
export type SettingKey = Infer<typeof settingKeyValidator>;
