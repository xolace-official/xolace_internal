import {
  paginationOptsValidator,
  paginationResultValidator,
  type Expression,
  type FilterBuilder,
  type NamedTableInfo,
} from "convex/server";
import { v } from "convex/values";

import { loadReviewing } from "./lib/reviewers";
import type { DataModel, Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import {
  activityKindValidator,
  KIND_ENTITY_TYPES,
  PROPOSAL_ACTIONS,
  type ActivityKind,
} from "./lib/activityKinds";
import { can, requireUser } from "./lib/auth";
import { ACTIVITY_LIMITS } from "./lib/constants";
import { loadDeciders } from "./lib/extensions";
import { FEEDBACK_ACTIONS } from "./lib/feedback";
import { isPending } from "./lib/reviews";
import { hidePendingEmail } from "./lib/settings";
import { activityEntityTypeValidator, type ActivityEntityType } from "./lib/validators";
import { loadUserDirectory, userSummaryValidator, type UserDirectory } from "./lib/views";
import { inTeam, loadActivePeople, type TeamId } from "./lib/teams";

/**
 * Reading the activity log (every change: who, what, when, before and after). Everyone sees it,
 * as everyone sees everything, except invite and password entries, which only admins see
 * (only people who can invite see invites at all). The app turns each entry into a sentence
 * (src/components/activity/).
 */

type ActivityFilter = FilterBuilder<NamedTableInfo<DataModel, "activity">>;

/** What happened to someone's password or sign-ins (convex/passwords.ts). */
const ACCOUNT_ACTIONS = [
  "user.password_reset_issued",
  "user.password_reset",
  "user.password_changed",
  "user.email_confirmed",
  "user.signed_out_elsewhere",
  "user.super_admin_given",
  "user.super_admin_taken",
] as const;

/** What someone may read here beyond what everyone does (convex/lib/access.ts). */
type Sees = {
  me: Id<"users">;
  invites: boolean;
  accounts: boolean;
  logs: boolean;
  emails: boolean;
};

function whatSees(user: Doc<"users">): Sees {
  const invites = can(user, "people", "invite");
  return {
    me: user._id,
    invites,
    accounts: can(user, "people", "manage"),
    logs: can(user, "logs", "see"),
    emails: invites || can(user, "rules", "edit"),
  };
}

/**
 * Not theirs to read: invites, passwords and sign-ins, other people's daily logs, or feedback
 * between others (`after.onlyFor`, the ids of who may), which not even an admin sees.
 */
function isHidden(entry: Doc<"activity">, sees: Sees): boolean {
  const onlyFor = (entry.after as { onlyFor?: Record<string, unknown> } | null | undefined)
    ?.onlyFor;
  if (onlyFor !== undefined && onlyFor[sees.me] !== true && entry.actorId !== sees.me) return true;
  if (entry.entityType === "invite") return !sees.invites;
  if (ACCOUNT_ACTIONS.some((action) => action === entry.action)) return !sees.accounts;
  if (entry.entityType !== "dailyLog" || sees.logs || entry.actorId === sees.me) return false;
  const after: unknown = entry.after; // a missed day has no actor: it names the person here
  return !(
    typeof after === "object" &&
    after !== null &&
    "userId" in after &&
    after.userId === sees.me
  );
}
/** The opposite of `isHidden`, as a query filter. */
function isVisible(q: ActivityFilter, sees: Sees): Expression<boolean> {
  return q.and(
    q.or(
      q.eq(q.field("after.onlyFor"), undefined),
      q.eq(q.field(`after.onlyFor.${sees.me}`), true),
      q.eq(q.field("actorId"), sees.me)
    ),
    sees.invites ? true : q.neq(q.field("entityType"), "invite"),
    ...(sees.accounts ? [] : ACCOUNT_ACTIONS.map((action) => q.neq(q.field("action"), action))),
    sees.logs
      ? true
      : q.or(
          q.neq(q.field("entityType"), "dailyLog"),
          q.eq(q.field("actorId"), sees.me),
          q.eq(q.field("after.userId"), sees.me)
        )
  );
}

/** One kind of change (convex/lib/activityKinds.ts, where `activityKindOf` says the same). */
function ofKind(q: ActivityFilter, kind: ActivityKind): Expression<boolean> {
  const typeIs = (types: readonly ActivityEntityType[]) =>
    q.or(...types.map((type) => q.eq(q.field("entityType"), type)));
  const proposal = q.or(...PROPOSAL_ACTIONS.map((action) => q.eq(q.field("action"), action)));
  if (kind === "work") return q.and(typeIs(KIND_ENTITY_TYPES.work), q.not(proposal));
  if (kind === "reviews") return q.or(typeIs(KIND_ENTITY_TYPES.reviews), proposal);
  return typeIs(KIND_ENTITY_TYPES[kind]);
}

/**
 * The tasks "About me" follows: the ones you own, peer review or proposed, and the ones waiting
 * on your decision (to verify, a request for more time; for whoever makes tasks, an idea). Deciding is
 * everyone's for admins, so only what's waiting on them counts, not every task they could decide.
 */
async function tasksAboutMe(ctx: QueryCtx, user: Doc<"users">): Promise<Id<"tasks">[]> {
  const cap = ACTIVITY_LIMITS.aboutTasks;
  const ids = new Set<Id<"tasks">>();
  const add = (tasks: Doc<"tasks">[]) => tasks.forEach((task) => ids.add(task._id));
  add(
    await ctx.db
      .query("tasks")
      .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", user._id))
      .take(cap)
  );
  add(await loadReviewing(ctx, user._id, cap));
  add(
    await ctx.db
      .query("tasks")
      .withIndex("by_proposedBy_and_status", (q) => q.eq("proposedBy", user._id))
      .take(cap)
  );
  const checkers = await loadDeciders(ctx, user.teamId, "check");
  const timeDeciders = await loadDeciders(ctx, user.teamId, "time");
  const toVerify = (
    await ctx.db
      .query("verifications")
      .withIndex("by_teamId_and_stage_and_decision_and_withdrawnAt", (q) =>
        q
          .eq("teamId", user.teamId)
          .eq("stage", "verification")
          .eq("decision", undefined)
          .eq("withdrawnAt", undefined)
      )
      .take(200)
  ).filter(isPending);
  for (const row of toVerify) {
    const task = await ctx.db.get("tasks", row.taskId);
    if (task !== null && task.status === "submitted" && (await checkers.canDecide(user, task))) {
      ids.add(task._id);
    }
  }
  const requests = await ctx.db
    .query("extensionRequests")
    .withIndex("by_teamId_and_status", (q) => q.eq("teamId", user.teamId).eq("status", "pending"))
    .take(200);
  for (const request of requests) {
    const task = await ctx.db.get("tasks", request.taskId);
    if (task !== null && (await timeDeciders.canDecide(user, task))) ids.add(task._id);
  }
  if (can(user, "work", "do")) {
    add(
      await ctx.db
        .query("tasks")
        .withIndex("by_teamId_and_status_and_deadline", (q) =>
          q.eq("teamId", user.teamId).eq("status", "proposed")
        )
        .take(200)
    );
  }
  return [...ids].slice(0, cap);
}

/**
 * "About me": what you did, what happened on the tasks `tasksAboutMe` follows (entries written
 * before tasks were tagged are found by the task's own id), and entries that name you (your role
 * or account, a daily log recorded as missed for you, a team rule pointing at you).
 */
function aboutMe(
  q: ActivityFilter,
  userId: Id<"users">,
  taskIds: Id<"tasks">[]
): Expression<boolean> {
  return q.or(
    q.eq(q.field("actorId"), userId),
    q.and(q.eq(q.field("entityType"), "user"), q.eq(q.field("entityId"), userId)),
    q.eq(q.field("after.userId"), userId),
    ...taskIds.flatMap((taskId) => [
      q.eq(q.field("taskId"), taskId),
      q.and(q.eq(q.field("entityType"), "task"), q.eq(q.field("entityId"), taskId)),
    ])
  );
}

const activityItemValidator = v.object({
  _id: v.id("activity"),
  timestamp: v.number(),
  action: v.string(),
  entityType: activityEntityTypeValidator,
  entityId: v.string(),
  before: v.optional(v.any()),
  after: v.optional(v.any()),
  /** Who did it; null for the system (e.g. the overdue job) or someone since removed. */
  actor: v.union(userSummaryValidator, v.null()),
  /** The task it's about, if any. */
  task: v.union(v.object({ _id: v.id("tasks"), title: v.string() }), v.null()),
  /** The feature it's about, if it's a feature entry. */
  feature: v.union(v.object({ _id: v.id("features"), title: v.string() }), v.null()),
  /** The person it's about, if it's a user entry (e.g. a role change). */
  person: v.union(userSummaryValidator, v.null()),
});

type Lookups = {
  directory: UserDirectory;
  tasks: Map<Id<"tasks">, Doc<"tasks"> | null>;
  features: Map<Id<"features">, Doc<"features"> | null>;
};

async function newLookups(ctx: QueryCtx, teamId: TeamId): Promise<Lookups> {
  return { directory: await loadUserDirectory(ctx, teamId), tasks: new Map(), features: new Map() };
}

async function toItem(ctx: QueryCtx, entry: Doc<"activity">, lookups: Lookups, sees: Sees) {
  // A team rule naming someone who hasn't joined: members see it without their email.
  const hide = !sees.emails && entry.entityType === "setting";
  const taskId =
    entry.taskId ??
    (entry.entityType === "task" ? ctx.db.normalizeId("tasks", entry.entityId) : null);
  let task = null;
  if (taskId !== null) {
    if (!lookups.tasks.has(taskId)) lookups.tasks.set(taskId, await ctx.db.get("tasks", taskId));
    const doc = lookups.tasks.get(taskId);
    task = doc ? { _id: doc._id, title: doc.title } : null;
  }
  const featureId =
    entry.entityType === "feature" ? ctx.db.normalizeId("features", entry.entityId) : null;
  let feature = null;
  if (featureId !== null) {
    if (!lookups.features.has(featureId)) {
      lookups.features.set(featureId, await ctx.db.get("features", featureId));
    }
    const doc = lookups.features.get(featureId);
    feature = doc ? { _id: doc._id, title: doc.title } : null;
  }
  // The person it's about: a user entry's user, the person a missed daily log was recorded for (the
  // entry has no actor: Cadence recorded it), or who a new task is for.
  const newTaskFor =
    entry.action === "task.created" &&
    typeof entry.after === "object" &&
    entry.after !== null &&
    "ownerId" in entry.after &&
    typeof entry.after.ownerId === "string"
      ? entry.after.ownerId
      : null;
  const missedFor =
    entry.action === "dailyLog.missed" &&
    typeof entry.after === "object" &&
    entry.after !== null &&
    "userId" in entry.after &&
    typeof entry.after.userId === "string"
      ? entry.after.userId
      : null;
  const personId =
    entry.entityType === "user"
      ? ctx.db.normalizeId("users", entry.entityId)
      : (missedFor ?? newTaskFor) !== null
        ? ctx.db.normalizeId("users", (missedFor ?? newTaskFor)!)
        : null;
  return {
    _id: entry._id,
    timestamp: entry.timestamp,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    before: hide ? hidePendingEmail(entry.before) : entry.before,
    after: hide ? hidePendingEmail(entry.after) : entry.after,
    actor: entry.actorId !== undefined ? (lookups.directory.get(entry.actorId) ?? null) : null,
    task,
    feature,
    person: personId !== null ? (lookups.directory.get(personId) ?? null) : null,
  };
}

/**
 * The team's activity, newest first, a page at a time. Optionally only what one person did, one
 * kind of change (the website's tabs) and/or only what's about you ("About me"). A filtered page
 * can come back short, even empty, while there are older ones (Convex stops reading at its limit);
 * the page offers "Show older" until the feed is done.
 */
export const feed = query({
  args: {
    paginationOpts: paginationOptsValidator,
    actorId: v.optional(v.id("users")),
    kind: v.optional(activityKindValidator),
    aboutMe: v.optional(v.boolean()),
  },
  returns: paginationResultValidator(activityItemValidator),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const sees = whatSees(user);
    const about = args.aboutMe === true ? await tasksAboutMe(ctx, user) : null;
    const { actorId, kind } = args;
    const ordered =
      actorId !== undefined
        ? ctx.db
            .query("activity")
            .withIndex("by_teamId_and_actorId", (q) =>
              q.eq("teamId", user.teamId).eq("actorId", actorId)
            )
            .order("desc")
        : ctx.db
            .query("activity")
            .withIndex("by_teamId", (q) => q.eq("teamId", user.teamId))
            .order("desc");
    const visible = ordered.filter((q) =>
      q.and(
        isVisible(q, sees),
        kind !== undefined ? ofKind(q, kind) : true,
        about !== null ? aboutMe(q, user._id, about) : true
      )
    );
    const result = await visible.paginate(args.paginationOpts);
    const lookups = await newLookups(ctx, user.teamId);
    const page = [];
    for (const entry of result.page) page.push(await toItem(ctx, entry, lookups, sees));
    return { ...result, page };
  },
});

/**
 * When you last had the Activity page open (null before your first visit), and how many changes
 * other people made since, up to `ACTIVITY_LIMITS.unseenCap`: the website sidebar's count and
 * the page's "new since you last looked" line. Your own changes don't count.
 */
export const seen = query({
  args: {},
  returns: v.object({ seenAt: v.union(v.number(), v.null()), unseen: v.number() }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const row = await ctx.db
      .query("activitySeen")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (row === null) return { seenAt: null, unseen: 0 };
    const sees = whatSees(user);
    let unseen = 0;
    // Newest first, stopping at the first entry you'd already seen (entries are stamped when
    // they're written, so insertion order is time order).
    const newest = ctx.db
      .query("activity")
      .withIndex("by_teamId", (q) => q.eq("teamId", user.teamId))
      .order("desc");
    for await (const entry of newest) {
      if (entry.timestamp <= row.seenAt || unseen >= ACTIVITY_LIMITS.unseenCap) break;
      if (entry.actorId === user._id || isHidden(entry, sees)) continue;
      // Feedback has a dot of its own (convex/feedback.ts).
      if (FEEDBACK_ACTIONS.includes(entry.action)) continue;
      unseen += 1;
    }
    return { seenAt: row.seenAt, unseen };
  },
});

/**
 * You've looked at the Activity page (called as it opens and closes). A personal bookmark, not
 * team data, so it writes no activity entry (like a phone's push token).
 */
export const markSeen = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const row = await ctx.db
      .query("activitySeen")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    if (row === null) await ctx.db.insert("activitySeen", { userId: user._id, seenAt: now });
    else if (row.seenAt < now) await ctx.db.patch("activitySeen", row._id, { seenAt: now });
    return null;
  },
});

/**
 * When each active person last changed something (their newest entry you may see), for the
 * Activity page's people. Someone who never has isn't listed.
 */
export const lastActive = query({
  args: {},
  returns: v.array(v.object({ userId: v.id("users"), at: v.number() })),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const sees = whatSees(user);
    const people = await loadActivePeople(ctx, user.teamId);
    const latest = [];
    for (const person of people) {
      const theirs = ctx.db
        .query("activity")
        .withIndex("by_teamId_and_actorId", (q) =>
          q.eq("teamId", user.teamId).eq("actorId", person._id)
        )
        .order("desc");
      const entry = await theirs.filter((q) => isVisible(q, sees)).first();
      if (entry !== null) latest.push({ userId: person._id, at: entry.timestamp });
    }
    return latest;
  },
});

/** One task's history (its changes, comments and extension requests), newest first. */
export const forTask = query({
  args: { taskId: v.id("tasks") },
  returns: v.array(activityItemValidator),
  handler: async (ctx, { taskId }) => {
    const user = await requireUser(ctx);
    // Another team's task has no history here.
    if (inTeam(await ctx.db.get("tasks", taskId), user.teamId) === null) return [];
    const tagged = await ctx.db
      .query("activity")
      .withIndex("by_taskId", (q) => q.eq("taskId", taskId))
      .order("desc")
      .take(200);
    // Entries written before tasks were tagged (Phase 4) are found by the task's own id.
    const untagged = await ctx.db
      .query("activity")
      .withIndex("by_entityType_and_entityId", (q) =>
        q.eq("entityType", "task").eq("entityId", taskId)
      )
      .order("desc")
      .take(200);
    const byId = new Map<Id<"activity">, Doc<"activity">>();
    for (const entry of [...tagged, ...untagged]) byId.set(entry._id, entry);
    const entries = [...byId.values()].sort((a, b) => b.timestamp - a.timestamp).slice(0, 200);
    const lookups = await newLookups(ctx, user.teamId);
    const items = [];
    const sees = whatSees(user);
    for (const entry of entries) items.push(await toItem(ctx, entry, lookups, sees));
    return items;
  },
});
