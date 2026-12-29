import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { isValidEmail, normalizeEmail } from "./lib/accounts";
import { diffFields, logActivity } from "./lib/activity";
import { loadTeamOf, requireHead, requireUser } from "./lib/auth";
import { checkPassword } from "./lib/checkPassword";
import { TEAM_LIMITS } from "./lib/constants";
import { appError } from "./lib/errors";
import { checkPicture } from "./lib/files";
import { makeHead } from "./lib/heads";
import { changeDetails, requirePicture } from "./lib/profile";
import { oneLine } from "./lib/tasks";
import { inTeam } from "./lib/teams";

/**
 * Your own team: its name, logo and how to reach it, which everyone on it sees and its head
 * changes; the head's steps to set it up (`saveProfile`, `saveTeam`, `finishSetup`: until the last
 * one, `requireUser` keeps the whole app closed, invites included); and handing over.
 * Making, pausing and closing teams is the super admin's (convex/teams.ts).
 */

/** Changes a new team's head can make while setting up, as well as afterwards. */
const SETUP_OR_ACTIVE = ["setup", "active"] as const;

type Details = {
  name?: string;
  about?: string;
  phone?: string;
  email?: string;
  domain?: string;
};
const detailsValidator = {
  name: v.optional(v.string()),
  about: v.optional(v.string()),
  phone: v.optional(v.string()),
  email: v.optional(v.string()),
  domain: v.optional(v.string()),
};

/** Domains anyone can get an address on, so they'd keep nobody out. */
const FREE_MAIL = [
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
];

/** "acme.com", from "acme.com", "@acme.com" or "https://acme.com/"; "" to leave it out. */
function cleanDomain(value: string): string {
  const domain = oneLine(value, "The email domain", TEAM_LIMITS.domain)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^.*@/, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
  if (domain === "") return "";
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
    throw appError("INVALID_ARGUMENT", "Enter a domain like company.com, or leave it empty.");
  }
  if (FREE_MAIL.includes(domain)) {
    throw appError(
      "INVALID_ARGUMENT",
      `Anyone can have a ${domain} address. Use your company's own, or leave it empty.`
    );
  }
  return domain;
}

/** Checks and saves the team's details, and records what changed. An empty one is taken away. */
async function saveDetails(
  ctx: MutationCtx,
  { user, team }: { user: Doc<"users">; team: Doc<"teams"> },
  args: Details
): Promise<void> {
  const next: Details = {};
  if (args.name !== undefined) {
    next.name = oneLine(args.name, "The team's name", TEAM_LIMITS.name);
    if (next.name === "") throw appError("INVALID_ARGUMENT", "Enter your team's name.");
  }
  if (args.about !== undefined) {
    next.about = oneLine(args.about, "What the team does", TEAM_LIMITS.about);
  }
  if (args.phone !== undefined) {
    next.phone = oneLine(args.phone, "The phone number", TEAM_LIMITS.phone);
    if (next.phone !== "" && !/^\+?[\d\s().-]{6,}$/.test(next.phone)) {
      throw appError("INVALID_ARGUMENT", "Enter a phone number, like +233 20 000 0000.");
    }
  }
  if (args.email !== undefined) {
    next.email = normalizeEmail(oneLine(args.email, "The email", TEAM_LIMITS.email));
    if (next.email !== "" && !isValidEmail(next.email)) {
      throw appError("INVALID_ARGUMENT", "Enter a valid email for the team, or leave it empty.");
    }
  }
  if (args.domain !== undefined) next.domain = cleanDomain(args.domain);

  const now = {
    name: team.name,
    about: team.about ?? "",
    phone: team.phone ?? "",
    email: team.email ?? "",
    domain: team.domain ?? "",
  };
  const changed = diffFields<Details>(now, next);
  if (changed === null) return;
  await ctx.db.patch(
    "teams",
    team._id,
    Object.fromEntries(Object.entries(changed.after).map(([k, text]) => [k, text || undefined]))
  );
  await logActivity(ctx, {
    teamId: team._id,
    actorId: user._id,
    entityType: "team",
    entityId: team._id,
    action: "team.updated",
    ...changed,
  });
}

/** The team's own page: what everyone on it sees. Null for people from before teams. */
export const get = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      name: v.string(),
      logo: v.union(v.string(), v.null()),
      about: v.string(),
      phone: v.string(),
      email: v.string(),
      domain: v.string(),
      head: v.union(v.object({ _id: v.id("users"), name: v.string() }), v.null()),
      isHead: v.boolean(),
      /** What whoever runs Cadence did to the team, newest first. Only its head sees it. */
      byCadence: v.array(
        v.object({
          _id: v.id("activity"),
          action: v.string(),
          after: v.optional(v.any()),
          at: v.number(),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const team = await loadTeamOf(ctx, user);
    if (team === null) return null;
    const head = team.headId === undefined ? null : await ctx.db.get("users", team.headId);
    const isHead = team.headId === user._id;
    const byCadence = [];
    if (isHead) {
      const entries = ctx.db
        .query("activity")
        .withIndex("by_entityType_and_entityId", (q) =>
          q.eq("entityType", "team").eq("entityId", team._id)
        )
        .order("desc");
      for (const entry of await entries.take(100)) {
        const actor = entry.actorId === undefined ? null : await ctx.db.get("users", entry.actorId);
        if (actor !== null && (actor.teamId === team._id || byCadence.length >= 20)) continue;
        const { _id, action: what, after, timestamp } = entry;
        byCadence.push({ _id, action: what, after, at: timestamp });
      }
    }
    return {
      name: team.name,
      logo: team.logoId === undefined ? null : await ctx.storage.getUrl(team.logoId),
      about: team.about ?? "",
      phone: team.phone ?? "",
      email: team.email ?? "",
      domain: team.domain ?? "",
      head: head === null ? null : { _id: head._id, name: head.name },
      isHead,
      byCadence,
    };
  },
});

/** Head: any of the team's details. */
export const update = mutation({
  args: detailsValidator,
  returns: v.null(),
  handler: async (ctx, args) => {
    await saveDetails(ctx, await requireHead(ctx), args);
    return null;
  },
});

/** Head: where to send a new logo's file; then `setLogo` with the id it answers with. */
export const logoUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireHead(ctx, SETUP_OR_ACTIVE);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Head: makes an uploaded file the team's logo (null: back to its initials). */
export const setLogo = mutation({
  args: { storageId: v.union(v.id("_storage"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { storageId }) => {
    const { user, team } = await requireHead(ctx, SETUP_OR_ACTIVE);
    if (storageId !== null) await checkPicture(ctx, storageId);
    else if (team.logoId === undefined) return null;
    if (team.logoId !== undefined) await ctx.storage.delete(team.logoId);
    await ctx.db.patch("teams", team._id, { logoId: storageId ?? undefined });
    await logActivity(ctx, {
      teamId: team._id,
      actorId: user._id,
      entityType: "team",
      entityId: team._id,
      action: storageId === null ? "team.logo_removed" : "team.logo_changed",
    });
    return null;
  },
});

/** Setting up, step 2: the head's own profile. */
export const saveProfile = mutation({
  args: { title: v.string(), about: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { user, team } = await requireHead(ctx, ["setup"]);
    if (args.title.trim() === "") throw appError("INVALID_ARGUMENT", "Say what you do.");
    requirePicture(user);
    await changeDetails(ctx, user, args);
    await reachStep(ctx, team, 3);
    return null;
  },
});

/** Setting up, step 3: the team's profile. */
export const saveTeam = mutation({
  args: { name: v.string(), about: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const head = await requireHead(ctx, ["setup"]);
    await saveDetails(ctx, head, args);
    await reachStep(ctx, head.team, 4);
    return null;
  },
});

/** Remembers how far they got. Going back to change an earlier step doesn't lose the later ones. */
async function reachStep(ctx: MutationCtx, team: Doc<"teams">, step: number): Promise<void> {
  if ((team.setupStep ?? 2) < step) await ctx.db.patch("teams", team._id, { setupStep: step });
}

/** Setting up, step 4: how to reach the team. From here on it's in use. */
export const finishSetup = mutation({
  args: { phone: v.string(), email: v.string(), domain: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const head = await requireHead(ctx, ["setup"]);
    const { user, team } = head;
    if ((team.setupStep ?? 2) < 4) {
      throw appError("INVALID_ARGUMENT", "Finish the steps before this one first.");
    }
    await saveDetails(ctx, head, args);
    await ctx.db.patch("teams", team._id, {
      status: "active",
      setupStep: 5,
      openedAt: Date.now(),
    });
    await logActivity(ctx, {
      teamId: team._id,
      actorId: user._id,
      entityType: "team",
      entityId: team._id,
      action: "team.set_up",
    });
    return null;
  },
});

/** "Your team is ready" was seen. Only for their own app, so it writes no activity entry. */
export const seenReady = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { team } = await requireHead(ctx);
    if (team.setupStep !== undefined) {
      await ctx.db.patch("teams", team._id, { setupStep: undefined });
    }
    return null;
  },
});

/** Head, with their password again: puts someone else on the team in charge. */
export const handOver = action({
  args: { userId: v.id("users"), password: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, password }) => {
    const email: string = await ctx.runQuery(internal.myTeam.headEmail, {});
    await checkPassword(ctx, email, password);
    await ctx.runMutation(internal.myTeam.applyHandOver, { userId });
    return null;
  },
});

/** Who is calling `handOver`, once they're known to be the head. */
export const headEmail = internalQuery({
  args: {},
  returns: v.string(),
  handler: async (ctx) => (await requireHead(ctx)).user.email,
});

/** `handOver`, after the password: it checks its caller again itself. */
export const applyHandOver = internalMutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const { user, team } = await requireHead(ctx);
    const next = inTeam(await ctx.db.get("users", userId), team._id);
    if (next === null) throw appError("NOT_FOUND", "That person doesn't exist.");
    await makeHead(ctx, team, next, user._id);
    return null;
  },
});
