import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import {
  findUnusedInvite,
  findUserByEmail,
  freshInviteCode,
  isValidEmail,
  normalizeEmail,
  revokeUserSessions,
} from "./lib/accounts";
import { logActivity } from "./lib/activity";
import { requireSuperAdmin } from "./lib/auth";
import { checkPassword } from "./lib/checkPassword";
import { INVITE_DAYS, PROFILE_LIMITS, TEAM_CLOSE_DAYS, TEAM_LIMITS } from "./lib/constants";
import { DAY_MS, longDate } from "./lib/dates";
import { emailIsOn, queueInviteEmail, queueTeamStoppedEmail } from "./lib/email";
import { appError } from "./lib/errors";
import { cleanHead, inviteHead, makeHead, pendingHead } from "./lib/heads";
import { formatInviteCode } from "./lib/inviteCodes";
import { queuePush } from "./lib/push";
import { cleanText, LIMITS, oneLine } from "./lib/tasks";
import { loadActivePeople } from "./lib/teams";
import { teamStatusValidator } from "./lib/validators";

/**
 * Every team on Cadence, for the super admin (`users.isSuperAdmin`; only
 * `inviteSuperAdmin` below, from the CLI, makes one, and they're on no team): make one, see how each is doing, pause it, close it, or give
 * it a new head. Its people and their logs are read and changed with the same functions as a team's own
 * (users.ofTeam, users.oneOfTeam, dailyLogs.range). Every change goes on that team's
 * own activity log, where its people see it. Big changes ask for the password again (`change`).
 *
 * The rest is for the CLI and the hourly jobs. A team's own side of this is convex/myTeam.ts.
 */

const inviteStateValidator = v.object({
  name: v.string(),
  email: v.string(),
  emailedAt: v.number(),
  emailStatus: v.union(
    v.literal("sending"),
    v.literal("sent"),
    v.literal("failed"),
    v.literal("off") // this deployment can't send email
  ),
  expiresAt: v.number(),
  /** Only when it couldn't be emailed, to pass on by hand. */
  code: v.union(v.string(), v.null()),
});

const teamRowValidator = v.object({
  _id: v.id("teams"),
  name: v.string(),
  logo: v.union(v.string(), v.null()),
  status: teamStatusValidator,
  people: v.number(),
  closesAt: v.union(v.number(), v.null()),
  /** The head, once they've joined. */
  headName: v.union(v.string(), v.null()),
  /** The head invited and not here yet. */
  invited: v.union(inviteStateValidator, v.null()),
});

async function toRow(ctx: QueryCtx, team: Doc<"teams">) {
  const invite = await pendingHead(ctx, team._id);
  const head = team.headId === undefined ? null : await ctx.db.get("users", team.headId);
  const expiresAt = invite?.expiresAt ?? 0;
  const isEmailed = invite?.emailStatus === "sending" || invite?.emailStatus === "sent";
  return {
    _id: team._id,
    name: team.name,
    logo: team.logoId === undefined ? null : await ctx.storage.getUrl(team.logoId),
    status: team.status,
    people: (await loadActivePeople(ctx, team._id)).length,
    closesAt: team.closesAt ?? null,
    headName: head?.name ?? null,
    invited:
      invite === null
        ? null
        : {
            name: invite.name ?? "",
            email: invite.email,
            emailedAt: expiresAt - INVITE_DAYS * DAY_MS,
            emailStatus: invite.emailStatus ?? ("off" as const),
            expiresAt,
            code: isEmailed ? null : (invite.code ?? null),
          },
  };
}

/** Super admin: every team, by name. */
export const list = query({
  args: {},
  returns: v.array(teamRowValidator),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    const teams = await ctx.db.query("teams").take(200);
    const rows = await Promise.all(teams.map((team) => toRow(ctx, team)));
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Super admin: one team, as they may see it. Null for a bad id. */
export const get = query({
  args: { teamId: v.string() },
  returns: v.union(
    v.null(),
    teamRowValidator.extend({
      about: v.string(),
      phone: v.string(),
      email: v.string(),
      domain: v.string(),
      headId: v.union(v.id("users"), v.null()),
      headEmail: v.union(v.string(), v.null()),
      since: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    await requireSuperAdmin(ctx);
    const teamId = ctx.db.normalizeId("teams", args.teamId);
    const team = teamId === null ? null : await ctx.db.get("teams", teamId);
    if (team === null) return null;
    const head = team.headId === undefined ? null : await ctx.db.get("users", team.headId);
    return {
      ...(await toRow(ctx, team)),
      about: team.about ?? "",
      phone: team.phone ?? "",
      email: team.email ?? "",
      domain: team.domain ?? "",
      headId: head?._id ?? null,
      headEmail: head?.email ?? null,
      since: team._creationTime,
    };
  },
});

async function requireTeam(ctx: QueryCtx, teamId: Id<"teams">): Promise<Doc<"teams">> {
  const team = await ctx.db.get("teams", teamId);
  if (team === null) throw appError("NOT_FOUND", "That team doesn't exist.");
  return team;
}

function cleanTeamName(value: string): string {
  const name = oneLine(value, "The team's name", TEAM_LIMITS.name);
  if (name === "") throw appError("INVALID_ARGUMENT", "Enter the team's name.");
  return name;
}

/** Super admin: a new team, and an email to its head to set it up (convex/myTeam.ts). */
export const create = mutation({
  args: { name: v.string(), headName: v.string(), headEmail: v.string() },
  returns: v.id("teams"),
  handler: async (ctx, args) => {
    const user = await requireSuperAdmin(ctx);
    const name = cleanTeamName(args.name);
    const head = cleanHead({ name: args.headName, email: args.headEmail });
    const teamId = await ctx.db.insert("teams", { name, status: "setup" });
    await logActivity(ctx, {
      teamId,
      actorId: user._id,
      entityType: "team",
      entityId: teamId,
      action: "team.created",
      after: { name },
    });
    await inviteHead(ctx, await requireTeam(ctx, teamId), head, user._id);
    return teamId;
  },
});

/** Super admin: a team's name. The rest of its details are its head's. */
export const rename = mutation({
  args: { teamId: v.id("teams"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireSuperAdmin(ctx);
    const team = await requireTeam(ctx, args.teamId);
    const name = cleanTeamName(args.name);
    if (name === team.name) return null;
    await ctx.db.patch("teams", team._id, { name });
    await logActivity(ctx, {
      teamId: team._id,
      actorId: user._id,
      entityType: "team",
      entityId: team._id,
      action: "team.updated",
      before: { name: team.name },
      after: { name },
    });
    return null;
  },
});

/** Super admin: emails the invited head again, with a new code. The old one stops working. */
export const emailHeadAgain = mutation({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    const user = await requireSuperAdmin(ctx);
    const invite = await pendingHead(ctx, teamId);
    if (invite === null) throw appError("INVALID_ARGUMENT", "The head has already joined.");
    const { code, expiresAt } = freshInviteCode(Date.now());
    await ctx.db.patch("invites", invite._id, { code, expiresAt });
    await queueInviteEmail(ctx, invite._id);
    await logActivity(ctx, {
      teamId,
      actorId: user._id,
      entityType: "invite",
      entityId: invite._id,
      action: "invite.code_renewed",
      before: { expiresAt: invite.expiresAt ?? null },
      after: { expiresAt },
    });
    return null;
  },
});

/** Super admin: a paused or closing team is in use again. */
export const start = mutation({
  args: { teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { teamId }) => {
    const user = await requireSuperAdmin(ctx);
    const team = await requireTeam(ctx, teamId);
    const now = Date.now();
    if (team.status !== "paused" && team.status !== "closing") return null;
    if (team.closesAt !== undefined && team.closesAt <= now) {
      throw appError("INVALID_ARGUMENT", "It's too late: this team has closed for good.");
    }
    // Closed before its head had finished setting it up: they carry on where they were.
    const wasNew =
      (team.setupStep !== undefined && team.setupStep < 5) ||
      (team.headId === undefined && (await pendingHead(ctx, teamId)) !== null);
    await ctx.db.patch("teams", teamId, {
      status: wasNew ? "setup" : "active",
      closesAt: undefined,
      ...(wasNew ? {} : { openedAt: now }),
    });
    await logActivity(ctx, {
      teamId,
      actorId: user._id,
      entityType: "team",
      entityId: teamId,
      action: "team.started",
      before: { status: team.status },
    });
    await queuePush(ctx, [team.headId], {
      kind: "to_check",
      title: `${team.name} is back`,
      body: "Everyone can use Cadence again.",
    });
    return null;
  },
});

const changeValidator = v.union(
  v.object({ kind: v.literal("pause") }),
  v.object({ kind: v.literal("close") }),
  v.object({ kind: v.literal("head"), name: v.string(), email: v.string() })
);

/** Super admin, with their password again: pause a team, close it, or choose its new head. */
export const change = action({
  args: { teamId: v.id("teams"), password: v.string(), change: changeValidator },
  returns: v.null(),
  handler: async (ctx, { teamId, password, change: what }) => {
    const email: string = await ctx.runQuery(internal.teams.superAdminEmail, {});
    await checkPassword(ctx, email, password);
    await ctx.runMutation(internal.teams.applyChange, { teamId, change: what });
    return null;
  },
});

/** Who is calling `change`, once they're known to be the super admin. */
export const superAdminEmail = internalQuery({
  args: {},
  returns: v.string(),
  handler: async (ctx) => (await requireSuperAdmin(ctx)).email,
});

/** `change`, after the password: it checks its caller again itself. */
export const applyChange = internalMutation({
  args: { teamId: v.id("teams"), change: changeValidator },
  returns: v.null(),
  handler: async (ctx, { teamId, change: what }) => {
    const user = await requireSuperAdmin(ctx);
    const team = await requireTeam(ctx, teamId);
    if (what.kind === "head") {
      await chooseHead(ctx, team, cleanHead(what), user);
      return null;
    }
    if (what.kind === "pause") {
      if (team.status !== "active") {
        throw appError("INVALID_ARGUMENT", "Only a team in use can be paused.");
      }
      await ctx.db.patch("teams", teamId, { status: "paused" });
    } else {
      if (team.status === "closing") return null;
      const closesAt = Date.now() + TEAM_CLOSE_DAYS * DAY_MS;
      await ctx.db.patch("teams", teamId, { status: "closing", closesAt });
    }
    const after = await requireTeam(ctx, teamId);
    await logActivity(ctx, {
      teamId,
      actorId: user._id,
      entityType: "team",
      entityId: teamId,
      action: what.kind === "pause" ? "team.paused" : "team.closing",
      before: { status: team.status },
      after: { closesAt: after.closesAt ?? null },
    });
    await queueTeamStoppedEmail(ctx, after);
    await queuePush(ctx, [team.headId], {
      kind: "to_check",
      title: `${team.name} is ${what.kind === "pause" ? "paused" : "closing"}`,
      body:
        after.closesAt === undefined
          ? "Nobody can use it for now. Nothing is lost."
          : `It closes for good on ${longDate(after.closesAt)}. Open Cadence to keep a copy of everything.`,
    });
    return null;
  },
});

/** Someone on the team takes over at once; anyone else is emailed and does when they join. */
async function chooseHead(
  ctx: MutationCtx,
  team: Doc<"teams">,
  head: { name: string; email: string },
  actor: Doc<"users">
): Promise<void> {
  if (team.status === "closing") {
    throw appError("INVALID_ARGUMENT", "This team is closing. Start it again first.");
  }
  const person = await findUserByEmail(ctx, head.email);
  if (person !== null && person.teamId === team._id) {
    await makeHead(ctx, team, person, actor._id);
  } else {
    await inviteHead(ctx, team, head, actor._id);
  }
}

/**
 * CLI: invites someone to run Cadence, with an account of its own that's on no team. They get an
 * email with a code, like everyone who joins; it's printed here when it can't be emailed. Run again
 * for a new code.
 *   convex run teams:inviteSuperAdmin "{email:'you@example.com',name:'Your Name'}"
 */
export const inviteSuperAdmin = internalMutation({
  args: { email: v.string(), name: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const name = oneLine(args.name, "Their name", PROFILE_LIMITS.name);
    if (name === "") throw appError("INVALID_ARGUMENT", "Enter their name.");
    if (!isValidEmail(email)) throw appError("INVALID_ARGUMENT", "Enter a valid email address.");
    if ((await loadActivePeople(ctx, undefined)).length > 0) {
      throw appError("INVALID_ARGUMENT", "Run teams:moveIn first.");
    }
    if ((await findUserByEmail(ctx, email)) !== null) {
      throw appError("CONFLICT", "This email already has an account. Use another one.");
    }
    // One place per email: an ordinary invite to a team gives way.
    const pending = await findUnusedInvite(ctx, email);
    if (pending?.isHead === true) {
      throw appError("CONFLICT", "This email is invited to lead a team. Use another one.");
    }
    if (pending !== null) {
      await ctx.db.delete("invites", pending._id);
      await logActivity(ctx, {
        teamId: pending.teamId,
        entityType: "invite",
        entityId: pending._id,
        action: "invite.revoked",
        before: { email, role: pending.role, title: pending.title },
      });
    }
    const { code, expiresAt } = freshInviteCode(Date.now());
    const inviteId = await ctx.db.insert("invites", {
      email,
      name,
      role: "admin", // means nothing without a team
      title: "",
      isSuperAdmin: true,
      code,
      expiresAt,
    });
    await queueInviteEmail(ctx, inviteId);
    await logActivity(ctx, {
      teamId: undefined,
      entityType: "invite",
      entityId: inviteId,
      action: "invite.created",
      after: { email, title: "Super admin", expiresAt },
    });
    return emailIsOn()
      ? `Emailed ${email} a code to join with.`
      : `Email is off. Their code is ${formatInviteCode(code)}.`;
  },
});

/**
 * CLI: someone no longer runs Cadence. Their account did nothing else, so it's switched off; anyone
 * who is on a team (from when that was allowed) just goes on as they were there.
 *   convex run teams:removeSuperAdmin "{email:'you@example.com'}"
 */
export const removeSuperAdmin = internalMutation({
  args: { email: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const user = await findUserByEmail(ctx, normalizeEmail(args.email));
    if (user?.isSuperAdmin !== true) {
      throw appError("NOT_FOUND", "Nobody with that email runs Cadence.");
    }
    const hasTeam = user.teamId !== undefined;
    await ctx.db.patch("users", user._id, {
      isSuperAdmin: undefined,
      ...(hasTeam ? {} : { isActive: false, pushToken: undefined }),
    });
    if (!hasTeam) await revokeUserSessions(ctx, user._id);
    await logActivity(ctx, {
      teamId: user.teamId,
      entityType: "user",
      entityId: user._id,
      action: "user.super_admin_taken",
    });
    return `${user.name} no longer runs Cadence.`;
  },
});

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
  "feedback",
  "feedbackPeople",
  "feedbackReplies",
  "chats",
  "chatPeople",
  "chatSeen",
  "chatMessages",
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
    // From then on, what has no team is theirs, and isn't to be put into one.
    const outside = await ctx.db
      .query("invites")
      .withIndex("by_teamId", (q) => q.eq("teamId", undefined))
      .take(MOVE_LIMIT);
    if (outside.some((invite) => invite.isSuperAdmin === true)) {
      throw appError(
        "INVALID_ARGUMENT",
        "Someone runs Cadence already, so there's nothing to move."
      );
    }
    const teamId = teams[0]?._id ?? (await ctx.db.insert("teams", { name, status: "active" }));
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

/** Hourly jobs that work a team at a time (crons.ts), each in its own transaction. Only teams in use. */
export const runForEach = internalMutation({
  args: { job: v.union(v.literal("recordMissed"), v.literal("digest")) },
  returns: v.null(),
  handler: async (ctx, { job }) => {
    const run = job === "digest" ? internal.digest.hourly : internal.dailyLogs.recordMissed;
    await ctx.scheduler.runAfter(0, run, {}); // whatever isn't in a team yet
    const open = ctx.db
      .query("teams")
      .withIndex("by_status_and_closesAt", (q) => q.eq("status", "active"));
    for await (const team of open) {
      await ctx.scheduler.runAfter(0, run, { teamId: team._id });
    }
    return null;
  },
});
