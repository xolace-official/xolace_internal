import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { env, type MutationCtx } from "../_generated/server";
import { EMAIL_LIMITS } from "./constants";
import { DAY_MS } from "./dates";

/**
 * Emails (convex/emails.ts sends them, through Resend). A mutation queues one after its change, so
 * a change that fails sends nothing. A queued job never holds a code: Convex keeps its arguments.
 */

/** Whether this deployment can send email: Resend's key and the address they come from are set. */
export function emailIsOn(): boolean {
  return Boolean(env.RESEND_API_KEY) && Boolean(env.RESEND_FROM_EMAIL);
}

/** Emails an invite its current code. When email is off, the admin shares the code themselves. */
export async function queueInviteEmail(ctx: MutationCtx, inviteId: Id<"invites">): Promise<void> {
  const isOn = emailIsOn();
  await ctx.db.patch("invites", inviteId, {
    emailStatus: isOn ? "sending" : undefined,
    proofHash: undefined, // the last email's button no longer confirms anything
  });
  if (isOn) await ctx.scheduler.runAfter(0, internal.emails.sendInvite, { inviteId });
}

/** Asks someone to confirm their address. Says why when it can't be sent just now. */
export async function queueConfirmEmail(
  ctx: MutationCtx,
  userId: Id<"users">
): Promise<"sent" | "off" | "too_soon" | "too_many"> {
  if (!emailIsOn()) return "off";
  const allowed = await countEmail(ctx, userId, "confirm");
  if (allowed !== "ok") return allowed;
  await ctx.scheduler.runAfter(0, internal.emails.sendConfirm, { userId });
  return "sent";
}

/** Emails a reset code, unless they've been sent too many. */
export async function queueResetEmail(ctx: MutationCtx, userId: Id<"users">): Promise<void> {
  if (!emailIsOn() || (await countEmail(ctx, userId, "reset")) !== "ok") return;
  await ctx.scheduler.runAfter(0, internal.emails.sendReset, { userId });
}

/** Tells someone their password changed, in case it wasn't them. */
export async function queuePasswordChangedEmail(
  ctx: MutationCtx,
  userId: Id<"users">
): Promise<void> {
  if (!emailIsOn()) return;
  await ctx.scheduler.runAfter(0, internal.emails.sendPasswordChanged, { userId, at: Date.now() });
}

/** Tells someone their account was deleted, and until when they can keep it. */
export async function queueAccountDeletedEmail(
  ctx: MutationCtx,
  userId: Id<"users">,
  deletesAt: number
): Promise<void> {
  if (!emailIsOn()) return;
  await ctx.scheduler.runAfter(0, internal.emails.sendAccountDeleted, { userId, deletesAt });
}

/** Tells a team's head it was paused, or is closing (`closesAt`: when it's erased). */
export async function queueTeamStoppedEmail(
  ctx: MutationCtx,
  team: { headId?: Id<"users">; name: string; closesAt?: number }
): Promise<void> {
  if (!emailIsOn() || team.headId === undefined) return;
  await ctx.scheduler.runAfter(0, internal.emails.sendTeamStopped, {
    userId: team.headId,
    teamName: team.name,
    closesAt: team.closesAt,
    at: Date.now(),
  });
}

/** Counts an email someone can ask for again and again: one a minute, a few a day. */
async function countEmail(
  ctx: MutationCtx,
  userId: Id<"users">,
  kind: "confirm" | "reset"
): Promise<"ok" | "too_soon" | "too_many"> {
  const now = Date.now();
  const sends = await ctx.db
    .query("emailSends")
    .withIndex("by_userId_and_kind", (q) => q.eq("userId", userId).eq("kind", kind))
    .order("desc")
    .take(EMAIL_LIMITS.perDay);
  const [newest] = sends;
  if (newest !== undefined && now - newest.sentAt < EMAIL_LIMITS.waitSeconds * 1000) {
    return "too_soon";
  }
  const recent = sends.filter((send) => now - send.sentAt < DAY_MS);
  if (recent.length >= EMAIL_LIMITS.perDay) return "too_many";
  for (const send of sends) {
    if (!recent.includes(send)) await ctx.db.delete("emailSends", send._id);
  }
  await ctx.db.insert("emailSends", { userId, kind, sentAt: now });
  return "ok";
}
