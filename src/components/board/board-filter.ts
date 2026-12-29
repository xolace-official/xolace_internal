import type { Id } from "@convex/_generated/dataModel";
import type { LiveTaskStatus } from "@convex/lib/validators";

import type { BoardGroup } from "./board-stats";

/** The filter menu's statuses: the workflow in five steps, not all seven stored ones. */
export const STATUS_FILTERS = [
  { key: "todo", label: "To do", statuses: ["todo"] },
  { key: "doing", label: "Doing", statuses: ["in_progress", "changes_requested"] },
  { key: "blocked", label: "Blocked", statuses: ["blocked"] },
  { key: "review", label: "In review", statuses: ["in_peer_review", "submitted"] },
  { key: "done", label: "Done", statuses: ["verified"] },
] as const satisfies readonly {
  key: string;
  label: string;
  statuses: readonly LiveTaskStatus[];
}[];

export type StatusFilter = (typeof STATUS_FILTERS)[number]["key"];

export type BoardFilter = { ownerId: Id<"users"> | null; status: StatusFilter | null };

export const NO_FILTER: BoardFilter = { ownerId: null, status: null };

/** The features with a task that matches, each with only its matching tasks. */
export function filterGroups(groups: readonly BoardGroup[], filter: BoardFilter): BoardGroup[] {
  const statuses: readonly string[] | undefined = STATUS_FILTERS.find(
    (option) => option.key === filter.status
  )?.statuses;
  return groups.flatMap((group) => {
    const tasks = group.tasks.filter(
      (task) =>
        (filter.ownerId === null || task.ownerId === filter.ownerId) &&
        (statuses === undefined || statuses.includes(task.status))
    );
    return tasks.length > 0 ? [{ ...group, tasks }] : [];
  });
}
