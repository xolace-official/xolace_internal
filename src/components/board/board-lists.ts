import { isDueSoon, isOverdue, type BoardGroup } from "./board-stats";

/** The pages the Board's quick tiles open: /board/<view>. */
export type BoardListView = "due-this-week" | "overdue" | "waiting";

export const BOARD_LISTS: Record<
  BoardListView,
  { title: string; empty: { title: string; text: string } }
> = {
  "due-this-week": {
    title: "This week",
    empty: { title: "A clear week", text: "Nothing is due in the next 7 days." },
  },
  overdue: { title: "Overdue", empty: { title: "Nothing late", text: "Every task is on time." } },
  waiting: {
    title: "Waiting",
    empty: { title: "Nothing waiting", text: "Every request has its answer." },
  },
};

export function isBoardListView(value: string | undefined): value is BoardListView {
  return value === "due-this-week" || value === "overdue" || value === "waiting";
}

/** The board's groups narrowed to one quick view's tasks; features with none drop out. */
export function boardGroupsFor(
  view: "due-this-week" | "overdue",
  groups: BoardGroup[],
  now: number
): BoardGroup[] {
  const keep = view === "overdue" ? isOverdue : isDueSoon;
  return groups.flatMap((group) => {
    const tasks = group.tasks.filter((task) => keep(task, now));
    return tasks.length > 0 ? [{ ...group, tasks }] : [];
  });
}
