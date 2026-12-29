import { getAuthUserId } from "@convex-dev/auth/server";

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { appError } from "./errors";
import { inTeam, loadActivePeople, type TeamId } from "./teams";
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
 * deactivated, or on a team that isn't set up yet, is paused or is closing.
 */
export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireAccount(ctx);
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

/** Whoever runs Cadence itself. Throws for everyone else, heads and admins included. */
export async function requireSuperAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.isSuperAdmin !== true) throw appError("FORBIDDEN", "You can't do this.");
  return user;
}

export function isAdmin(user: Doc<"users">): boolean {
  return user.role === "admin";
}

/** The signed-in, active admin. Throws for everyone else. */
export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!isAdmin(user)) throw appError("FORBIDDEN", "Only admins can do this.");
  return user;
}

/**
 * Someone the team's other admins can't demote, deactivate or reset the password of: the head (who
 * hands over instead) and whoever runs Cadence.
 */
export async function isProtected(ctx: QueryCtx, user: Doc<"users">): Promise<boolean> {
  return user.isSuperAdmin === true || (await loadTeamOf(ctx, user))?.headId === user._id;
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
