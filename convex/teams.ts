import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { logActivity } from "./lib/activity";
import { appError } from "./lib/errors";
import { cleanText, LIMITS } from "./lib/tasks";

/** Tables whose rows belong to a team, apart from `activity` (the longest: moved in batches). */
const TEAM_TABLES = [
  "users",
  "features",
  "tasks",
  "extensionRequests",
  "verifications",
  "dailyLogs",
  "missedDays",
  "talks",
  "talkPoints",
  "invites",
  "settings",
] as const;

/** Rows of one table moved at once; more than that fails, changing nothing. */
const MOVE_LIMIT = 1000;
const ACTIVITY_BATCH = 500;

/**
 * CLI, once on a deployment from before teams: makes the first team and puts everyone and
 * everything already there into it. All in one go, so nobody ever sees half of their work; the
 * activity log follows in batches. Run again, it moves nothing twice.
 *   convex run teams:moveIn "{name:'Acme'}"
 */
export const moveIn = internalMutation({
  args: { name: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const name = cleanText(args.name, "Team name", { required: true, max: LIMITS.title });
    const teams = await ctx.db.query("teams").take(2);
    if (teams.length > 1 || (teams.length === 1 && teams[0].name !== name)) {
      throw appError("INVALID_ARGUMENT", "This deployment already has teams.");
    }
    const teamId = teams[0]?._id ?? (await ctx.db.insert("teams", { name }));
    let moved = 0;
    for (const table of TEAM_TABLES) {
      const all = await ctx.db.query(table).take(MOVE_LIMIT + 1);
      if (all.length > MOVE_LIMIT) {
        throw appError("INVALID_ARGUMENT", `Too many rows in ${table} to move at once.`);
      }
      const rows = all.filter((row) => row.teamId === undefined);
      for (const row of rows) await ctx.db.patch(table, row._id, { teamId });
      moved += rows.length;
    }
    if (teams.length === 0) {
      await logActivity(ctx, {
        teamId,
        entityType: "team",
        entityId: teamId,
        action: "team.created",
        after: { name },
      });
    }
    await ctx.scheduler.runAfter(0, internal.teams.moveInActivity, { teamId });
    return `${name}: moved in ${moved} rows; the activity log is following.`;
  },
});

/** The activity log's part of `moveIn`, a batch at a time. */
export const moveInActivity = internalMutation({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    const rows = await ctx.db
      .query("activity")
      .withIndex("by_teamId", (q) => q.eq("teamId", undefined))
      .take(ACTIVITY_BATCH);
    for (const row of rows) await ctx.db.patch("activity", row._id, { teamId });
    if (rows.length === ACTIVITY_BATCH) {
      await ctx.scheduler.runAfter(0, internal.teams.moveInActivity, { teamId });
    }
    return null;
  },
});

/** Hourly jobs that work a team at a time (crons.ts), each in its own transaction. */
export const runForEach = internalMutation({
  args: { job: v.union(v.literal("recordMissed"), v.literal("digest")) },
  returns: v.null(),
  handler: async (ctx, { job }) => {
    const run = job === "digest" ? internal.digest.hourly : internal.dailyLogs.recordMissed;
    await ctx.scheduler.runAfter(0, run, {}); // whatever isn't in a team yet
    for await (const team of ctx.db.query("teams")) {
      await ctx.scheduler.runAfter(0, run, { teamId: team._id });
    }
    return null;
  },
});
