import type { Role } from "./validators";

/**
 * What someone can do on their team: a level for each part of Cadence, lowest first. Shared with
 * the app. A role is where they start; whoever manages people can then set a level by hand, kept on
 * the person (`users.access`) only where it differs from the role. The head of a team is always an
 * admin with nothing set by hand, so they can do everything.
 *
 * Whatever the levels, everyone sees the Board, tasks, talks and the team, suggests ideas, updates
 * their own tasks, reviews code when picked, and writes their own log.
 */
export const ACCESS_LEVELS = {
  /** do: makes tasks and features, answers ideas. edit: also changes them, and marks them live. */
  work: ["see", "do", "edit"],
  /** invite: also invites. manage: also levels, roles, reset codes and switching accounts off. */
  people: ["see", "invite", "manage"],
  /** Other people's daily logs. Your own are always yours to see. */
  logs: ["none", "see"],
  /** check: says finished work is done, or not. time: also decides requests for more time. */
  checks: ["see", "check", "time"],
  /** edit: changes the team's rules. */
  rules: ["see", "edit"],
} as const;

export type AccessArea = keyof typeof ACCESS_LEVELS;
export type Access = { [A in AccessArea]: (typeof ACCESS_LEVELS)[A][number] };
export const ACCESS_AREAS = Object.keys(ACCESS_LEVELS) as AccessArea[];

export const ACCESS_OF_ROLE: Record<Role, Access> = {
  admin: { work: "edit", people: "manage", logs: "see", checks: "time", rules: "edit" },
  member: { work: "see", people: "see", logs: "see", checks: "see", rules: "see" },
};

/** Someone, or an invite: a role, and what was set by hand. */
type Holder = { role: Role; access?: Partial<Access> };

export function accessOf({ role, access }: Holder): Access {
  return { ...ACCESS_OF_ROLE[role], ...access };
}

const rank = (area: AccessArea, level: string): number =>
  (ACCESS_LEVELS[area] as readonly string[]).indexOf(level);

/** Whether this access reaches `level` in one part. */
export function reaches<A extends AccessArea>(access: Access, area: A, level: Access[A]): boolean {
  return rank(area, access[area]) >= rank(area, level);
}

/** Whether `inner` allows nothing that `outer` doesn't. */
export function isWithin(inner: Access, outer: Access): boolean {
  return ACCESS_AREAS.every((area) => reaches(outer, area, inner[area]));
}

/**
 * Whether someone with `mine` may manage someone with `theirs`: they can't do more. Logs don't
 * count: keeping them from someone is about privacy, and shouldn't stop them running the team.
 */
export function mayManage(mine: Access, theirs: Access): boolean {
  return isWithin({ ...theirs, logs: "none" }, mine);
}

/** What both allow: the lower level in every part. */
export function lowerOf(a: Access, b: Access): Access {
  const lower = { ...a };
  const take = <A extends AccessArea>(area: A) => {
    if (reaches(a, area, b[area])) lower[area] = b[area];
  };
  ACCESS_AREAS.forEach(take);
  return lower;
}

/** What to keep on someone with this role so they have `access`; undefined when the role says it all. */
export function setByHand(role: Role, access: Access): Partial<Access> | undefined {
  const entries = ACCESS_AREAS.filter((area) => access[area] !== ACCESS_OF_ROLE[role][area]).map(
    (area) => [area, access[area]]
  );
  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as Partial<Access>);
}
