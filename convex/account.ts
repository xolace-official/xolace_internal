import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { diffFields, logActivity } from "./lib/activity";
import { loadActiveAdmins, requireUser } from "./lib/auth";
import { EMAILED_CODE, PICTURE_LIMITS, PROFILE_LIMITS } from "./lib/constants";
import { queueConfirmEmail } from "./lib/email";
import { appError } from "./lib/errors";
import { normalizeInviteCode } from "./lib/inviteCodes";
import { hashCode } from "./lib/oneTimeCodes";
import { clip, firstName, queuePush } from "./lib/push";
import { cleanText } from "./lib/tasks";
import { pushKindValidator, taskStatusValidator } from "./lib/validators";

/**
 * Your own account, from Account and Settings: your details (never the email: it's how you sign
 * in), your picture, which notifications you get, a copy of your data, and reporting a problem.
 * Everything here acts on the caller; nobody can change someone else's.
 */

/** Changes the caller's name, what they do, or their line about themselves. */
export const update = mutation({
  args: {
    name: v.optional(v.string()),
    title: v.optional(v.string()),
    about: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await changeDetails(ctx, await requireUser(ctx), args);
    return null;
  },
});

/**
 * "Finish your profile", shown once after joining: saves what they wrote (nothing, when they skip
 * it) and doesn't show again. That it was shown is only for their own app, so it writes no activity
 * entry; what they changed does.
 */
export const finishProfile = mutation({
  args: { title: v.optional(v.string()), about: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await changeDetails(ctx, user, args);
    if (user.needsProfile !== undefined) {
      await ctx.db.patch("users", user._id, { needsProfile: undefined });
    }
    return null;
  },
});

async function changeDetails(
  ctx: MutationCtx,
  user: Doc<"users">,
  args: { name?: string; title?: string; about?: string }
): Promise<void> {
  const next: { name?: string; title?: string; about?: string } = {};
  if (args.name !== undefined) {
    next.name = oneLine(args.name, "Your name", PROFILE_LIMITS.name);
    if (next.name === "") throw appError("INVALID_ARGUMENT", "Enter your name.");
  }
  if (args.title !== undefined) {
    next.title = oneLine(args.title, "What you do", PROFILE_LIMITS.title);
  }
  if (args.about !== undefined) {
    next.about = oneLine(args.about, "The line about you", PROFILE_LIMITS.about);
  }
  const changed = diffFields({ name: user.name, title: user.title, about: user.about ?? "" }, next);
  if (changed === null) return;
  await ctx.db.patch("users", user._id, changed.after);
  await logActivity(ctx, {
    teamId: user.teamId,
    actorId: user._id,
    entityType: "user",
    entityId: user._id,
    action: "user.profile_changed",
    ...changed,
  });
}

/**
 * Emails the caller a code (and a button) to confirm their address. "just_sent": one went less than
 * a minute ago (joining sends one), so that's the one to use.
 */
export const sendConfirmEmail = mutation({
  args: {},
  returns: v.union(v.literal("sent"), v.literal("just_sent"), v.literal("confirmed")),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.emailVerificationTime !== undefined) return "confirmed";
    const result = await queueConfirmEmail(ctx, user._id);
    if (result === "off") throw appError("INVALID_ARGUMENT", "Cadence can't send emails yet.");
    if (result === "too_soon") return "just_sent";
    if (result === "too_many") {
      throw appError("INVALID_ARGUMENT", "That's enough emails for today. Try again tomorrow.");
    }
    return "sent";
  },
});

/**
 * Confirms the caller's address with the code from their email. False for a wrong or expired one
 * rather than an error, so the wrong try is counted (an error would undo the count).
 */
export const confirmEmail = mutation({
  args: { code: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { code }) => {
    const user = await requireUser(ctx);
    if (user.emailVerificationTime !== undefined) return true;
    const row = await ctx.db
      .query("emailConfirmations")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    const now = Date.now();
    if (row === null || row.expiresAt < now || row.attempts >= EMAILED_CODE.attempts) return false;
    if ((await hashCode(normalizeInviteCode(code.slice(0, 64)))) !== row.codeHash) {
      await ctx.db.patch("emailConfirmations", row._id, { attempts: row.attempts + 1 });
      return false;
    }
    await ctx.db.delete("emailConfirmations", row._id);
    await ctx.db.patch("users", user._id, { emailVerificationTime: now });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.email_confirmed",
    });
    return true;
  },
});

/** Trimmed, on one line, and not too long. */
function oneLine(value: string, label: string, max: number): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length > max) {
    throw appError("INVALID_ARGUMENT", `${label} can be at most ${max} characters.`);
  }
  return text;
}

/** Where to send a new picture's file; then `setPicture` with the id it answers with. */
export const pictureUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Makes an uploaded file the caller's picture. The one before it is deleted. */
export const setPicture = mutation({
  args: { storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { storageId }) => {
    const user = await requireUser(ctx);
    const file = await ctx.db.system.get("_storage", storageId);
    if (file === null) throw appError("NOT_FOUND", "That picture didn't arrive. Try again.");
    if (!PICTURE_LIMITS.types.some((type) => type === file.contentType)) {
      throw appError("INVALID_ARGUMENT", "Choose a photo: JPEG, PNG or WebP.");
    }
    if (file.size > PICTURE_LIMITS.bytes) {
      throw appError("INVALID_ARGUMENT", "That picture is too big. Choose a smaller one.");
    }
    // One file, one person: otherwise changing one picture would delete someone else's.
    const holder = await ctx.db
      .query("users")
      .withIndex("by_pictureId", (q) => q.eq("pictureId", storageId))
      .first();
    if (holder !== null) {
      throw appError("INVALID_ARGUMENT", "That picture is already in use.");
    }
    if (user.pictureId !== undefined) await ctx.storage.delete(user.pictureId);
    await ctx.db.patch("users", user._id, { pictureId: storageId });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.picture_changed",
    });
    return null;
  },
});

/** Back to initials. */
export const removePicture = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.pictureId === undefined) return null;
    await ctx.storage.delete(user.pictureId);
    await ctx.db.patch("users", user._id, { pictureId: undefined });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.picture_removed",
    });
    return null;
  },
});

/**
 * Turns one kind of notification on or off for the caller. A personal choice, not team data, so
 * it writes no activity entry (like the "last looked" bookmark).
 */
export const setPush = mutation({
  args: { kind: pushKindValidator, isOn: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { kind, isOn }) => {
    const user = await requireUser(ctx);
    const muted = (user.mutedPushes ?? []).filter((other) => other !== kind);
    if (!isOn) muted.push(kind);
    await ctx.db.patch("users", user._id, { mutedPushes: muted });
    return null;
  },
});

/** The most of each thing `myData` gives, newest first. */
const DATA_LIMIT = 200;

/** The caller's own data, to keep: their details, tasks, daily logs, and points for them. */
export const myData = query({
  args: {},
  returns: v.object({
    name: v.string(),
    title: v.string(),
    about: v.string(),
    email: v.string(),
    joinedAt: v.number(),
    tasks: v.array(
      v.object({
        title: v.string(),
        status: taskStatusValidator,
        progress: v.number(),
        deadline: v.optional(v.number()),
      })
    ),
    logs: v.array(
      v.object({
        date: v.string(),
        done: v.string(),
        next: v.optional(v.string()),
        blockers: v.optional(v.string()),
      })
    ),
    points: v.array(v.object({ text: v.string(), date: v.string() })),
  }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_ownerId_and_deadline", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(DATA_LIMIT);
    const logs = await ctx.db
      .query("dailyLogs")
      .withIndex("by_userId_and_date", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(DATA_LIMIT);
    const points = await ctx.db
      .query("talkPoints")
      .withIndex("by_forUserId_and_status", (q) => q.eq("forUserId", user._id))
      .order("desc")
      .take(DATA_LIMIT);
    return {
      name: user.name,
      title: user.title,
      about: user.about ?? "",
      email: user.email,
      joinedAt: user._creationTime,
      tasks: tasks.map(({ title, status, progress, deadline }) => ({
        title,
        status,
        progress,
        deadline,
      })),
      logs: logs.map(({ date, done, next, blockers }) => ({ date, done, next, blockers })),
      points: points.map(({ text, firstDate }) => ({ text, date: firstDate })),
    };
  },
});

/** Something in the app isn't right: it goes on the Activity page, and the admins are told. */
export const reportProblem = mutation({
  args: { text: v.string(), version: v.string(), phone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const text = cleanText(args.text, "What went wrong", {
      required: true,
      max: PROFILE_LIMITS.problem,
    });
    await logActivity(ctx, {
      teamId: user.teamId,
      actorId: user._id,
      entityType: "user",
      entityId: user._id,
      action: "user.problem_reported",
      after: { text, version: clip(args.version, 40), phone: clip(args.phone, 40) },
    });
    const admins = await loadActiveAdmins(ctx, user.teamId);
    await queuePush(
      ctx,
      admins,
      {
        kind: "to_check",
        title: "Problem reported",
        body: `${firstName(user)}: ${clip(text, 120)}`,
        url: "/activity",
      },
      { except: user._id }
    );
    return null;
  },
});
