import { reaches, type Access, type AccessArea } from "@convex/lib/access";

import { useSignedInUser } from "./use-current-user";

/**
 * Whether you can do something on your team, e.g. `useCan("work", "do")` to make tasks. It only
 * decides what's offered: the server checks every action itself (convex/lib/access.ts).
 */
export function useCan<A extends AccessArea>(area: A, level: Access[A]): boolean {
  return reaches(useSignedInUser().can, area, level);
}
