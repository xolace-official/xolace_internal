import { v, type Infer, type ObjectType } from "convex/values";

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { requireAssignableUser } from "./auth";
import { MAX_REVIEWERS, MAX_TASK_PEOPLE } from "./constants";
import { endOfDayGmt, toDateOnly } from "./dates";
import { appError } from "./errors";
import { taskKindValidator, taskPriorityValidator } from "./validators";
import { inTeam, type TeamId } from "./teams";

/** Length limits for user-entered text. */
export const LIMITS = {
  title: 120,
  description: 4000,
  expectedResult: 2000,
  sourceNote: 500,
  criterion: 300,
  criteria: 20,
  reason: 1000,
  note: 1000,
  comment: 2000,
} as const;

/** A task on the board: not a proposal and not a declined one. */
export function isLiveTask(task: Doc<"tasks">): boolean {
  return task.status !== "proposed" && task.status !== "declined";
}

/** Trims `value`; throws INVALID_ARGUMENT if it's required and empty, or too long. */
export function cleanText(
  value: string,
  label: string,
  { required, max }: { required: boolean; max: number }
): string {
  const text = value.trim();
  if (required && text.length === 0) throw appError("INVALID_ARGUMENT", `${label} is required.`);
  if (text.length > max) {
    throw appError("INVALID_ARGUMENT", `${label} must be ${max} characters or fewer.`);
  }
  return text;
}

/** Trimmed, on one line, and not too long. */
export function oneLine(value: string, label: string, max: number): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length > max) {
    throw appError("INVALID_ARGUMENT", `${label} can be at most ${max} characters.`);
  }
  return text;
}

/** Trims criteria and drops blank ones. Live tasks need at least one. */
export function cleanCriteria(criteria: string[], { required }: { required: boolean }): string[] {
  const cleaned = criteria.map((c) => c.trim()).filter((c) => c.length > 0);
  if (required && cleaned.length === 0) {
    throw appError("INVALID_ARGUMENT", "Say when it's done: add at least one line.");
  }
  if (cleaned.length > LIMITS.criteria) {
    throw appError("INVALID_ARGUMENT", `Use at most ${LIMITS.criteria} lines for when it's done.`);
  }
  if (cleaned.some((c) => c.length > LIMITS.criterion)) {
    throw appError(
      "INVALID_ARGUMENT",
      `Each line for when it's done must be ${LIMITS.criterion} characters or fewer.`
    );
  }
  return cleaned;
}

/** "YYYY-MM-DD" → end of that day in GMT. Throws if invalid or already past. */
export function parseDeadline(dateOnly: string, now: number): number {
  const deadline = endOfDayGmt(dateOnly);
  if (deadline === null) throw appError("INVALID_ARGUMENT", "Pick a valid deadline date.");
  if (deadline < now) throw appError("INVALID_ARGUMENT", "The deadline can't be in the past.");
  return deadline;
}

export async function requireFeature(
  ctx: QueryCtx,
  featureId: Id<"features">,
  teamId: TeamId
): Promise<Doc<"features">> {
  const feature = inTeam(await ctx.db.get("features", featureId), teamId);
  if (feature === null) throw appError("NOT_FOUND", "That feature doesn't exist.");
  return feature;
}

export async function requireTask(
  ctx: QueryCtx,
  taskId: Id<"tasks">,
  teamId: TeamId
): Promise<Doc<"tasks">> {
  const task = inTeam(await ctx.db.get("tasks", taskId), teamId);
  if (task === null) throw appError("NOT_FOUND", "That task doesn't exist.");
  return task;
}

/** Arguments for planning a live task: create, edit, and approving a proposal. */
export const taskPlanArgs = {
  title: v.string(),
  description: v.string(),
  kind: taskKindValidator,
  acceptanceCriteria: v.array(v.string()),
  ownerId: v.id("users"),
  peerReviewerId: v.optional(v.id("users")),
  // Others who can review the code too: any one of them decides.
  alsoReviewerIds: v.optional(v.array(v.id("users"))),
  deadline: v.string(), // "YYYY-MM-DD"
  priority: taskPriorityValidator,
};
export type TaskPlanInput = ObjectType<typeof taskPlanArgs>;

/**
 * The others a new task is also for. Each gets a task of their own: the same plan, their own
 * progress and check. Only the code reviewer can differ (nobody reviews their own code).
 */
export const alsoForValidator = v.optional(
  v.array(
    v.object({
      ownerId: v.id("users"),
      peerReviewerId: v.optional(v.id("users")),
      alsoReviewerIds: v.optional(v.array(v.id("users"))),
    })
  )
);

export type TaskPlan = {
  title: string;
  description: string;
  kind: TaskPlanInput["kind"];
  acceptanceCriteria: string[];
  ownerId: Id<"users">;
  peerReviewerId: Id<"users"> | undefined;
  alsoReviewerIds: Id<"users">[] | undefined;
  deadline: number;
  priority: TaskPlanInput["priority"];
};

/**
 * Validates everything a live task needs and returns the cleaned fields:
 * owner (and reviewer for code tasks) active and different, at least one criterion, and a
 * deadline that isn't past and falls on or before the feature's.
 */
export async function validateTaskPlan(
  ctx: QueryCtx,
  feature: Doc<"features">,
  input: TaskPlanInput,
  now: number,
  /** When editing: the task's current deadline, kept as-is if the date wasn't changed. */
  currentDeadline?: number
): Promise<TaskPlan> {
  if (feature.status === "shipped") {
    throw appError("INVALID_ARGUMENT", "This feature has shipped; it can't take new work.");
  }
  const title = cleanText(input.title, "Title", { required: true, max: LIMITS.title });
  const description = cleanText(input.description, "Description", {
    required: false,
    max: LIMITS.description,
  });
  const acceptanceCriteria = cleanCriteria(input.acceptanceCriteria, { required: true });

  // An unchanged date stays valid even once it has passed (e.g. editing an overdue task).
  const deadline =
    currentDeadline !== undefined && toDateOnly(currentDeadline) === input.deadline
      ? currentDeadline
      : parseDeadline(input.deadline, now);
  if (deadline > feature.deadline) {
    throw appError(
      "INVALID_ARGUMENT",
      "The task's deadline must be on or before the feature's deadline."
    );
  }

  await requireAssignableUser(ctx, input.ownerId, feature.teamId);
  let peerReviewerId: Id<"users"> | undefined;
  let alsoReviewerIds: Id<"users">[] | undefined;
  if (input.kind === "code") {
    if (input.peerReviewerId === undefined) {
      throw appError("INVALID_ARGUMENT", "Code tasks need someone to review the code.");
    }
    const reviewers = [...new Set([input.peerReviewerId, ...(input.alsoReviewerIds ?? [])])];
    if (reviewers.includes(input.ownerId)) {
      throw appError("INVALID_ARGUMENT", "Someone other than the owner has to review the code.");
    }
    if (reviewers.length > MAX_REVIEWERS) {
      throw appError(
        "INVALID_ARGUMENT",
        `Choose up to ${MAX_REVIEWERS} people to review the code.`
      );
    }
    for (const id of reviewers) await requireAssignableUser(ctx, id, feature.teamId);
    const [first, ...others] = reviewers;
    peerReviewerId = first;
    alsoReviewerIds = others.length > 0 ? others : undefined;
  }

  return {
    title,
    description,
    kind: input.kind,
    acceptanceCriteria,
    ownerId: input.ownerId,
    peerReviewerId,
    alsoReviewerIds,
    deadline,
    priority: input.priority,
  };
}

/**
 * One plan per person: the task's owner, then everyone it's also for. All of them are checked before
 * anything is written. The person in `first` (whoever had the idea) leads, if it's for them.
 */
export async function validateTaskPlans(
  ctx: QueryCtx,
  feature: Doc<"features">,
  { alsoFor = [], ...input }: TaskPlanInput & { alsoFor?: Infer<typeof alsoForValidator> },
  now: number,
  first?: Id<"users">
): Promise<[TaskPlan, ...TaskPlan[]]> {
  const { ownerId, peerReviewerId, alsoReviewerIds } = input;
  const people = [{ ownerId, peerReviewerId, alsoReviewerIds }, ...alsoFor];
  if (new Set(people.map((person) => person.ownerId)).size < people.length) {
    throw appError("INVALID_ARGUMENT", "Choose each person once.");
  }
  if (people.length > MAX_TASK_PEOPLE) {
    throw appError("INVALID_ARGUMENT", `A task can go to up to ${MAX_TASK_PEOPLE} people at once.`);
  }
  people.sort((a, b) => Number(b.ownerId === first) - Number(a.ownerId === first));
  const [lead, ...rest] = people;
  const plans: [TaskPlan, ...TaskPlan[]] = [
    await validateTaskPlan(ctx, feature, { ...input, alsoReviewerIds: undefined, ...lead }, now),
  ];
  for (const person of rest) {
    plans.push(
      await validateTaskPlan(ctx, feature, { ...input, alsoReviewerIds: undefined, ...person }, now)
    );
  }
  return plans;
}

/** Latest deadline among a feature's tasks that count (not declined), or null if none. */
export async function latestTaskDeadline(
  ctx: QueryCtx,
  featureId: Id<"features">
): Promise<number | null> {
  const tasks = await ctx.db
    .query("tasks")
    .withIndex("by_featureId_and_status", (q) => q.eq("featureId", featureId))
    .take(500);
  let latest: number | null = null;
  for (const task of tasks) {
    if (task.status === "declined" || task.deadline === undefined) continue;
    if (latest === null || task.deadline > latest) latest = task.deadline;
  }
  return latest;
}
