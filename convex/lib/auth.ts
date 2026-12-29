import { getAuthUserId } from "@convex-dev/auth/server";

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { accessOf, mayManage, reaches, type Access, type AccessArea } from "./access";
import { appError } from "./errors";
import { inTeam, loadActivePeople, runsCadence, type TeamId } from "./teams";
import type { TeamStatus } from "./validators";

/**
 * Permission helpers. Every public query and mutation calls one of these first.
 * They take a QueryCtx, so they work in mutations too.
 */

/** The signed-in user's document, or null when signed out. Does not check `isActive`. */
export async function getCurrentUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  return await ctx.db.get("users", userId);
}

/**
 * The signed-in, active user, whatever state their team is in. Only for their own account (and
 * setting the team up): anything about the team's work takes `requireUser`.
 */
export async function requireAccount(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (user === null) throw appError("UNAUTHENTICATED", "Please sign in to continue.");
  if (!user.isActive) {
    throw appError("ACCOUNT_INACTIVE", "Your account has been deactivated. Ask an admin for help.");
  }
  return user;
}

/** The team someone is on; null only for people from before teams. */
export async function loadTeamOf(ctx: QueryCtx, user: Doc<"users">): Promise<Doc<"teams"> | null> {
  return user.teamId === undefined ? null : await ctx.db.get("teams", user.teamId);
}

const NOT_OPEN = {
  setup: "Finish setting up your team first.",
  paused: "Your team is paused.",
  closing: "Your team is closing.",
} as const;

/**
 * The signed-in, active user, on a team that's in use. Throws for everyone else: signed out,
 * deactivated, running Cadence (on no team), or on a team that isn't set up yet, paused or closing.
 */
export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireAccount(ctx);
  if (runsCadence(user)) {
    throw appError("FORBIDDEN", "You run Cadence, so you're not on a team.");
  }
  const team = await loadTeamOf(ctx, user);
  if (team !== null && team.status !== "active") {
    throw appError("TEAM_NOT_OPEN", NOT_OPEN[team.status]);
  }
  return user;
}

/** The head of a team in one of these states, and the team. Throws for everyone else. */
export async function requireHead(
  ctx: QueryCtx,
  states: readonly TeamStatus[] = ["active"]
): Promise<{ user: Doc<"users">; team: Doc<"teams"> }> {
  const user = await requireAccount(ctx);
  const team = await loadTeamOf(ctx, user);
  if (team === null || team.headId !== user._id) {
    throw appError("FORBIDDEN", "Only the head of the team can do this.");
  }
  if (!states.includes(team.status)) {
    throw appError(
      "TEAM_NOT_OPEN",
      team.status === "active" ? "Your team is already set up." : NOT_OPEN[team.status]
    );
  }
  return { user, team };
}

/** Whoever runs Cadence itself, on no team. Throws for everyone else, heads and admins included. */
export async function requireSuperAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireAccount(ctx);
  if (!runsCadence(user)) throw appError("FORBIDDEN", "You can't do this.");
  return user;
}

export function isAdmin(user: Doc<"users">): boolean {
  return user.role === "admin";
}

/** Whether someone's access reaches `level` in one part (convex/lib/access.ts). */
export function can<A extends AccessArea>(user: Doc<"users">, area: A, level: Access[A]): boolean {
  return reaches(accessOf(user), area, level);
}

/** The signed-in, active user, if their access reaches `level` in this part. Throws for the rest. */
export async function requireAccess<A extends AccessArea>(
  ctx: QueryCtx,
  area: A,
  level: Access[A]
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!can(user, area, level)) {
    throw appError("FORBIDDEN", "You can't do this on your team. Ask its head if you need to.");
  }
  return user;
}

/** The team's active people whose access reaches `level` in this part, e.g. to tell them something waits. */
export async function loadPeopleWhoCan<A extends AccessArea>(
  ctx: QueryCtx,
  teamId: TeamId,
  area: A,
  level: Access[A]
): Promise<Doc<"users">[]> {
  return (await loadActivePeople(ctx, teamId)).filter((user) => can(user, area, level));
}

/**
 * Before changing someone else's account: never the head's, nor someone
 * who can do more than you. Otherwise a reset code or a role would be a way to more than you have.
 */
export async function assertCanManage(
  ctx: QueryCtx,
  actor: Doc<"users">,
  person: Doc<"users">
): Promise<void> {
  if (await isProtected(ctx, person)) {
    throw appError(
      "FORBIDDEN",
      "They run the team, so this can't be changed. The head can hand over first."
    );
  }
  if (!mayManage(accessOf(actor), accessOf(person))) {
    throw appError("FORBIDDEN", "They can do more than you, so ask the head of your team.");
  }
}

/**
 * Someone you're about to change, and you: a person on your own team, if you manage people there;
 * or anyone on any team, for whoever runs Cadence. Throws for everyone else.
 */
export async function requirePersonToManage(
  ctx: QueryCtx,
  userId: Id<"users">
): Promise<{ admin: Doc<"users">; user: Doc<"users"> }> {
  const caller = await requireAccount(ctx);
  const found = await ctx.db.get("users", userId);
  if (runsCadence(caller)) {
    if (found?.teamId === undefined) throw appError("NOT_FOUND", "That person doesn't exist.");
    return { admin: caller, user: found };
  }
  const admin = await requireAccess(ctx, "people", "manage");
  const user = inTeam(found, admin.teamId);
  if (user === null) throw appError("NOT_FOUND", "That person doesn't exist.");
  return { admin, user };
}

/**
 * Someone the team's other admins can't demote, deactivate or reset the password of: its head, who
 * hands over instead.
 */
export async function isProtected(ctx: QueryCtx, user: Doc<"users">): Promise<boolean> {
  return (await loadTeamOf(ctx, user))?.headId === user._id;
}

/** Someone on the team who can be given work (owner, peer reviewer, verifier): active. */
export async function requireAssignableUser(
  ctx: QueryCtx,
  userId: Id<"users">,
  teamId: TeamId
): Promise<Doc<"users">> {
  const user = inTeam(await ctx.db.get("users", userId), teamId);
  if (user === null) throw appError("NOT_FOUND", "That user doesn't exist.");
  if (!user.isActive) {
    throw appError("INVALID_ARGUMENT", `${user.name} is deactivated and can't be assigned work.`);
  }
  return user;
}

/** The team's active admins. */
export async function loadActiveAdmins(ctx: QueryCtx, teamId: TeamId): Promise<Doc<"users">[]> {
  return (await loadActivePeople(ctx, teamId)).filter(isAdmin);
}

/** How many active admins the team has; used to stop the last one from being removed. */
export async function countActiveAdmins(ctx: QueryCtx, teamId: TeamId): Promise<number> {
  return (await loadActiveAdmins(ctx, teamId)).length;
}
