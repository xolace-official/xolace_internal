import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { logActivity } from "./lib/activity";
import { requireSuperAdmin } from "./lib/auth";
import { appError } from "./lib/errors";
import { cleanText } from "./lib/tasks";
import { isNewer, isVersion } from "./lib/versions";

/**
 * New versions of the app, so an older one can say so when it opens (src/components/update-gate.tsx).
 * One is announced from the CLI once phones can get it (scripts/send-update.mjs). Whoever runs
 * Cadence decides whether everyone has to have it.
 */

/** Versions read at once, the newest: more than anyone is ever behind. */
const READ = 100;
const NOTES_MAX = 500;

const newest = async (ctx: QueryCtx): Promise<Doc<"releases">[]> =>
  await ctx.db.query("releases").order("desc").take(READ);

/**
 * What a phone on `version` could move to, or null when it has the latest. The one query anyone can
 * ask, signed in or not: a version everyone must have can't depend on signing in first.
 */
export const newerThan = query({
  args: { version: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      version: v.string(),
      notes: v.string(),
      runtimeVersion: v.string(),
      iosUrl: v.union(v.string(), v.null()),
      androidUrl: v.union(v.string(), v.null()),
      /** This one, or one between it and theirs, is one everyone must have. */
      isRequired: v.boolean(),
    })
  ),
  handler: async (ctx, { version }) => {
    const missed = (await newest(ctx)).filter((release) => isNewer(release.version, version));
    if (missed.length === 0) return null;
    const { iosUrl, androidUrl, notes, runtimeVersion, version: latest } = missed[0];
    return {
      version: latest,
      notes,
      runtimeVersion,
      iosUrl: iosUrl ?? null,
      androidUrl: androidUrl ?? null,
      isRequired: missed.some((release) => release.isRequired),
    };
  },
});

/** Whoever runs Cadence: the versions so far, the newest first. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("releases"),
      _creationTime: v.number(),
      version: v.string(),
      notes: v.string(),
      isRequired: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    await requireSuperAdmin(ctx);
    return (await newest(ctx))
      .slice(0, 20)
      .map(({ _id, _creationTime, version, notes, isRequired }) => ({
        _id,
        _creationTime,
        version,
        notes,
        isRequired,
      }));
  },
});

/** Whoever runs Cadence: everyone must have the newest version, or nobody has to. */
export const setRequired = mutation({
  args: { isRequired: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { isRequired }) => {
    const user = await requireSuperAdmin(ctx);
    const releases = await newest(ctx);
    if (releases.length === 0) throw appError("NOT_FOUND", "No version has been sent out yet.");
    // Off means off: not one of the earlier ones either.
    const change = isRequired ? releases.slice(0, 1) : releases;
    for (const release of change) {
      if (release.isRequired === isRequired) continue;
      await ctx.db.patch("releases", release._id, { isRequired });
    }
    await logActivity(ctx, {
      teamId: user.teamId, // none: it's about the app, not a team
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: isRequired ? "user.update_required" : "user.update_optional",
      after: { version: releases[0].version },
    });
    return null;
  },
});

/** Why this version can't be announced, or null: asked before anything is sent to phones. */
async function problemWith(ctx: QueryCtx, version: string): Promise<string | null> {
  if (!isVersion(version)) return `"${version}" isn't a version like 1.2.3.`;
  const [last] = await newest(ctx);
  return last !== undefined && !isNewer(version, last.version)
    ? `${version} isn't newer than ${last.version}, the last one sent out.`
    : null;
}

/** CLI (scripts/send-update.mjs): checks a version before it is sent. */
export const check = internalQuery({
  args: { version: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { version }) => await problemWith(ctx, version),
});

/**
 * CLI (scripts/send-update.mjs), once phones can get it: older versions offer it when they open.
 * The links to a build are kept from the last one unless new ones are given.
 */
export const announce = internalMutation({
  args: {
    version: v.string(),
    notes: v.string(),
    runtimeVersion: v.string(),
    isRequired: v.optional(v.boolean()),
    iosUrl: v.optional(v.string()),
    androidUrl: v.optional(v.string()),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const problem = await problemWith(ctx, args.version);
    if (problem !== null) throw appError("INVALID_ARGUMENT", problem);
    for (const url of [args.iosUrl, args.androidUrl]) {
      if (url !== undefined && !/^https:\/\/\S+$/.test(url)) {
        throw appError("INVALID_ARGUMENT", "A link starts with https://.");
      }
    }
    const [last] = await newest(ctx);
    const notes = cleanText(args.notes, "What's new", { required: true, max: NOTES_MAX });
    const isRequired = args.isRequired ?? false;
    const releaseId = await ctx.db.insert("releases", {
      version: args.version,
      notes,
      runtimeVersion: args.runtimeVersion,
      isRequired,
      iosUrl: args.iosUrl ?? last?.iosUrl,
      androidUrl: args.androidUrl ?? last?.androidUrl,
    });
    await logActivity(ctx, {
      teamId: undefined, // it's about the app, not a team
      entityType: "setting",
      entityId: releaseId,
      action: "setting.version_announced",
      after: { version: args.version, isRequired },
    });
    return `Version ${args.version} announced${isRequired ? ", and everyone must have it" : ""}.`;
  },
});
