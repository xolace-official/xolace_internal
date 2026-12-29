import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import {
  findUnusedInvite,
  findUserByEmail,
  freshInviteCode,
  isValidEmail,
  normalizeEmail,
} from "./accounts";
import { logActivity } from "./activity";
import { PROFILE_LIMITS } from "./constants";
import { queueInviteEmail } from "./email";
import { appError } from "./errors";
import { firstName, queuePush } from "./push";
import { oneLine } from "./tasks";

/** The team's head who hasn't joined yet, if one is invited. */
export async function pendingHead(
  ctx: QueryCtx,
  teamId: Id<"teams">
): Promise<Doc<"invites"> | null> {
  return await ctx.db
    .query("invites")
    .withIndex("by_isHead_and_teamId_and_usedAt", (q) =>
      q.eq("isHead", true).eq("teamId", teamId).eq("usedAt", undefined)
    )
    .order("desc")
    .first();
}

/** Trims and checks a head's name and email. */
export function cleanHead(head: { name: string; email: string }): { name: string; email: string } {
  const name = oneLine(head.name, "The head's name", PROFILE_LIMITS.name);
  const email = normalizeEmail(head.email);
  if (name === "") throw appError("INVALID_ARGUMENT", "Enter the head's name.");
  if (!isValidEmail(email)) throw appError("INVALID_ARGUMENT", "Enter a valid email address.");
  return { name, email };
}

/** "kofi@acme.com" fits "acme.com"; anything fits a team with no domain. */
export function checkDomain(team: Doc<"teams"> | null, email: string): void {
  if (team?.domain === undefined || email.endsWith(`@${team.domain}`)) return;
  throw appError("INVALID_ARGUMENT", `Only ${team.domain} emails can join this team.`);
}

/**
 * Invites someone to be a team's head, by email. They become it when they join; until then nothing
 * changes. An earlier head invite, or this person's ordinary one on the same team, gives way.
 */
export async function inviteHead(
  ctx: MutationCtx,
  team: Doc<"teams">,
  { name, email }: { name: string; email: string },
  actorId: Id<"users">
): Promise<void> {
  checkDomain(team, email);
  if ((await findUserByEmail(ctx, email)) !== null) {
    throw appError("CONFLICT", "Someone with this email already has an account.");
  }
  const pending = await findUnusedInvite(ctx, email);
  if (pending !== null && pending.teamId !== team._id) {
    throw appError("CONFLICT", "This email is already invited to another team.");
  }
  if (pending !== null) await ctx.db.delete("invites", pending._id);
  const earlier = await pendingHead(ctx, team._id);
  if (earlier !== null) await ctx.db.delete("invites", earlier._id);

  const { code, expiresAt } = freshInviteCode(Date.now());
  const inviteId = await ctx.db.insert("invites", {
    teamId: team._id,
    email,
    name,
    role: "admin",
    title: "", // what they do is theirs to say
    isHead: true,
    invitedBy: actorId,
    code,
    expiresAt,
  });
  await queueInviteEmail(ctx, inviteId);
  await logActivity(ctx, {
    teamId: team._id,
    actorId,
    entityType: "invite",
    entityId: inviteId,
    action: "invite.created",
    after: { email, role: "admin", title: "Head", expiresAt },
  });
}

/** Puts someone already on the team in charge. The head before them stays an admin. */
export async function makeHead(
  ctx: MutationCtx,
  team: Doc<"teams">,
  next: Doc<"users">,
  actorId: Id<"users">
): Promise<void> {
  if (team.headId === next._id) {
    throw appError("INVALID_ARGUMENT", `${firstName(next)} is already the head of the team.`);
  }
  if (!next.isActive) {
    throw appError("INVALID_ARGUMENT", `${firstName(next)} is deactivated. Choose someone else.`);
  }
  const before = team.headId === undefined ? null : await ctx.db.get("users", team.headId);
  // Someone invited to take over would otherwise do so later.
  const invited = await pendingHead(ctx, team._id);
  if (invited !== null) await ctx.db.delete("invites", invited._id);
  await ctx.db.patch("teams", team._id, { headId: next._id });
  // An admin with nothing set by hand: a head can do everything (convex/lib/access.ts).
  await ctx.db.patch("users", next._id, { role: "admin", access: undefined });
  await logActivity(ctx, {
    teamId: team._id,
    actorId,
    entityType: "team",
    entityId: team._id,
    action: "team.head_changed",
    before: { name: before?.name ?? null },
    after: { userId: next._id, name: next.name },
  });
  await queuePush(
    ctx,
    [next._id],
    {
      kind: "to_check",
      title: `You're the head of ${team.name}`,
      body: "You decide who joins and what they can do.",
    },
    { except: actorId }
  );
}
