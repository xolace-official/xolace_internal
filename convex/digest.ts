import { v } from "convex/values";

import { isReviewer } from "./lib/reviewers";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { can } from "./lib/auth";
import { addDays, isWeekendDate, toDateOnly } from "./lib/dates";
import { loadDeciders } from "./lib/extensions";
import { queuePush } from "./lib/push";
import { getSettingValue } from "./lib/settings";
import { OWNER_WORKING_STATUSES } from "./lib/validators";
import { loadActivePeople, type TeamId } from "./lib/teams";

/**
 * The morning digest and the evening log reminder (Phase 7), sent by one hourly job at the hours
 * set in Team rules (whole hours, team time = GMT). The digest goes to everyone with a phone and
 * something to say: their tasks due in the next 48 hours and their overdue ones (only those still
 * in their hands), everything waiting on them (peer reviews, tasks to verify, requests for more
 * time they decide, and proposals for admins), and whether their last weekday's log is missing
 * (Monday checks Friday). It also counts what a talk left for them that nobody has dealt with. The reminder goes on weekdays to anyone whose log for today isn't in.
 * Neither changes data, so neither writes an activity entry.
 */

const HOUR_MS = 60 * 60 * 1000;
const DIGEST_WINDOW_MS = 48 * HOUR_MS;

/** "08:00" → 8; null for anything else. */
function hourOf(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^([01]\d|2[0-3]):\d\d$/.exec(value);
  return match === null ? null : Number(match[1]);
}

/** The weekday before `date` (Monday → Friday). */
export function lastWeekday(date: string): string | null {
  let day = addDays(date, -1);
  while (day !== null && isWeekendDate(day)) day = addDays(day, -1);
  return day;
}

/** "Fri", "Thu"… for a "YYYY-MM-DD" date. */
function weekdayName(date: string): string {
  return (
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(`${date}T00:00:00Z`).getUTCDay()] ??
    ""
  );
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

async function people(ctx: MutationCtx, teamId: TeamId): Promise<Doc<"users">[]> {
  return (await loadActivePeople(ctx, teamId)).filter((u) => u.pushToken !== undefined);
}

async function hasLog(ctx: MutationCtx, user: Doc<"users">, date: string): Promise<boolean> {
  const log = await ctx.db
    .query("dailyLogs")
    .withIndex("by_userId_and_date", (q) => q.eq("userId", user._id).eq("date", date))
    .first();
  return log !== null;
}

/** The digest's lines for one person, or [] when there's nothing to say. */
async function digestLines(
  ctx: MutationCtx,
  user: Doc<"users">,
  now: number,
  waiting: {
    submitted: Doc<"tasks">[];
    inReview: Doc<"tasks">[];
    requests: { task: Doc<"tasks"> }[];
    proposals: number;
    checkers: Awaited<ReturnType<typeof loadDeciders>>;
    timeDeciders: Awaited<ReturnType<typeof loadDeciders>>;
  }
): Promise<string[]> {
  const lines: string[] = [];
  // By status, so years of finished tasks can't crowd out today's.
  let overdue = 0;
  let dueSoon = 0;
  for (const status of OWNER_WORKING_STATUSES) {
    const mine = await ctx.db
      .query("tasks")
      .withIndex("by_ownerId_and_status", (q) => q.eq("ownerId", user._id).eq("status", status))
      .take(200);
    for (const { deadline } of mine) {
      if (deadline === undefined || deadline > now + DIGEST_WINDOW_MS) continue;
      if (deadline < now) overdue++;
      else dueSoon++;
    }
  }
  if (dueSoon > 0) lines.push(`${plural(dueSoon, "task")} due in the next 48 hours`);
  if (overdue > 0) lines.push(`${overdue} overdue`);

  const reviews = waiting.inReview.filter((task) => isReviewer(task, user._id));
  let toVerify = 0;
  for (const task of waiting.submitted) {
    if (await waiting.checkers.canDecide(user, task)) toVerify++;
  }
  let requests = 0;
  for (const { task } of waiting.requests) {
    if (await waiting.timeDeciders.canDecide(user, task)) requests++;
  }
  const waitingParts = [
    reviews.length + toVerify > 0 ? plural(reviews.length + toVerify, "review") : null,
    requests > 0 ? plural(requests, "time request") : null,
    can(user, "work", "do") && waiting.proposals > 0 ? plural(waiting.proposals, "idea") : null,
  ].filter((part) => part !== null);
  if (waitingParts.length > 0) lines.push(`waiting on you: ${waitingParts.join(", ")}`);

  const fromTalks = (
    await ctx.db
      .query("talkPoints")
      .withIndex("by_forUserId_and_status", (q) => q.eq("forUserId", user._id).eq("status", "open"))
      .take(100)
  ).length;
  if (fromTalks > 0) lines.push(`${plural(fromTalks, "thing")} from talks for you`);

  // On weekdays: the last weekday's log, from the day after they joined (their join day never
  // counts).
  const today = toDateOnly(now);
  const day = isWeekendDate(today) ? null : lastWeekday(today);
  if (day !== null && day > toDateOnly(user._creationTime) && !(await hasLog(ctx, user, day))) {
    lines.push(`${weekdayName(day) === "Fri" ? "Friday's" : "yesterday's"} log is missing`);
  }
  return lines;
}

/** Hourly for each team (crons.ts): the digest at its hour, the weekday reminder at its. */
export const hourly = internalMutation({
  args: { teamId: v.optional(v.id("teams")) },
  returns: v.object({ digests: v.number(), reminders: v.number() }),
  handler: async (ctx, { teamId }) => {
    const now = Date.now();
    const hour = new Date(now).getUTCHours();
    const today = toDateOnly(now);
    let digests = 0;
    let reminders = 0;

    if (hourOf(await getSettingValue(ctx, teamId, "morningDigestTime")) === hour) {
      const waiting = {
        submitted: await ctx.db
          .query("tasks")
          .withIndex("by_teamId_and_status_and_deadline", (q) =>
            q.eq("teamId", teamId).eq("status", "submitted")
          )
          .take(200),
        inReview: await ctx.db
          .query("tasks")
          .withIndex("by_teamId_and_status_and_deadline", (q) =>
            q.eq("teamId", teamId).eq("status", "in_peer_review")
          )
          .take(200),
        requests: [] as { task: Doc<"tasks"> }[],
        proposals: (
          await ctx.db
            .query("tasks")
            .withIndex("by_teamId_and_status_and_deadline", (q) =>
              q.eq("teamId", teamId).eq("status", "proposed")
            )
            .take(200)
        ).length,
        checkers: await loadDeciders(ctx, teamId, "check"),
        timeDeciders: await loadDeciders(ctx, teamId, "time"),
      };
      for (const request of await ctx.db
        .query("extensionRequests")
        .withIndex("by_teamId_and_status", (q) => q.eq("teamId", teamId).eq("status", "pending"))
        .take(200)) {
        const task = await ctx.db.get("tasks", request.taskId);
        if (task !== null) waiting.requests.push({ task });
      }
      for (const user of await people(ctx, teamId)) {
        const lines = await digestLines(ctx, user, now, waiting);
        if (lines.length === 0) continue;
        const body = lines.join(" · ");
        await queuePush(ctx, [user], {
          kind: "summary",
          title: "Your day on Cadence",
          body: body.charAt(0).toUpperCase() + body.slice(1),
          url: "/my-tasks",
        });
        digests++;
      }
    }

    if (
      hourOf(await getSettingValue(ctx, teamId, "dailyLogReminderTime")) === hour &&
      !isWeekendDate(today)
    ) {
      for (const user of await people(ctx, teamId)) {
        // Not on the day they joined (it never counts), nor once today's log is in.
        if (toDateOnly(user._creationTime) >= today || (await hasLog(ctx, user, today))) continue;
        await queuePush(ctx, [user], {
          kind: "log_reminder",
          title: "Daily log",
          body: "Your log for today isn't in yet. It locks at midnight.",
          url: "/logs/write",
        });
        reminders++;
      }
    }
    return { digests, reminders };
  },
});
