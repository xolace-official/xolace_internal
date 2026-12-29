import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * Teams: every person, and everything they work on, belongs to one team, and nobody sees another
 * team's. Each public function takes the team from its signed-in caller (`user.teamId`), never
 * from its arguments: lists read a team-first index, and anything looked up by id goes through
 * `inTeam`, so another team's reads as not there.
 *
 * `undefined` is what a deployment held before teams existed. It matches only itself, so the app
 * works the same before and after `teams:moveIn` puts it all into a team. The other person with no
 * team is whoever runs Cadence (`runsCadence`), who is refused everything a team has.
 */
export type TeamId = Id<"teams"> | undefined;

/** The document if it's this team's; null if it's another team's (or there's none). */
export function inTeam<T extends { teamId?: Id<"teams"> }>(doc: T | null, teamId: TeamId) {
  return doc !== null && doc.teamId === teamId ? doc : null;
}

/**
 * Whether someone runs Cadence itself: the super admin. They're on no team, so nobody is both that
 * and a head or a member; a flag left on someone who is on a team gives them nothing.
 */
export function runsCadence(user: Doc<"users">): boolean {
  return user.isSuperAdmin === true && user.teamId === undefined;
}

/** The team's active people. */
export async function loadActivePeople(ctx: QueryCtx, teamId: TeamId): Promise<Doc<"users">[]> {
  const people = await ctx.db
    .query("users")
    .withIndex("by_teamId_and_isActive", (q) => q.eq("teamId", teamId).eq("isActive", true))
    .take(500);
  // Before teams, "no team" is everyone there was: whoever runs Cadence isn't one of them.
  return people.filter((person) => !runsCadence(person));
}

/** The first team made on this deployment, for the commands run by hand (seed, demo data). */
export async function firstTeamId(ctx: QueryCtx): Promise<TeamId> {
  return (await ctx.db.query("teams").first())?._id;
}
