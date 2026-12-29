import type { FunctionReturnType } from "convex/server";

import type { api } from "@convex/_generated/api";
import { formatDeadline, relativeDay } from "@convex/lib/dates";
import type { TaskView } from "@convex/lib/views";

import { isDueSoon, isOverdue } from "@/components/board/board-stats";
import { capital } from "@/components/board/task-lines";
import type { Line } from "@/components/ui/line-list";
import { TASK_STATUS_LABELS } from "@/constants/labels";

type Mine = FunctionReturnType<typeof api.tasks.mine>;
type Open = (taskId: string) => void;

export type TimeGroup = { title: string; lines: Line[] };

/** How a task stands, when that's more than "it's yours to do". */
const NOTABLE: Partial<Record<TaskView["status"], string>> = {
  blocked: "Blocked",
  changes_requested: "Changes asked for",
  in_peer_review: "In review",
  submitted: "In review",
};

/** Your tasks by when they're due: late, the next 7 days, later, then done. Empty groups drop out. */
export function groupByTime(data: Mine, now: number, onOpen: Open): TimeGroup[] {
  const features = new Map(data.features.map((f) => [f._id, f.title]));
  const groups: Record<"Late" | "This week" | "Later" | "Done", TaskView[]> = {
    Late: [],
    "This week": [],
    Later: [],
    Done: [],
  };
  // The server sends them soonest first.
  for (const task of data.owned) {
    if (task.status === "verified") groups.Done.push(task);
    else if (isOverdue(task, now)) groups.Late.push(task);
    else if (isDueSoon(task, now)) groups["This week"].push(task);
    else groups.Later.push(task);
  }
  groups.Done.sort((a, b) => (b.verifiedAt ?? 0) - (a.verifiedAt ?? 0));

  return Object.entries(groups).flatMap(([title, tasks]) =>
    tasks.length === 0
      ? []
      : [
          {
            title,
            lines: tasks.map((task) => ({
              key: task._id,
              name: task.owner?.name ?? "?",
              percent: task.status === "verified" ? 100 : task.progress,
              title: task.title,
              detail: [NOTABLE[task.status], features.get(task.featureId)]
                .filter(Boolean)
                .join(", "),
              aside:
                title === "Done" || task.deadline === undefined
                  ? undefined
                  : title === "Later"
                    ? formatDeadline(task.deadline, now)
                    : capital(relativeDay(task.deadline, now)),
              isLate: title === "Late",
              onPress: () => onOpen(task._id),
            })),
          },
        ]
  );
}

/** The tasks you've proposed: waiting for an admin, or turned down. */
export function ideaLines(data: Mine, onOpen: Open): Line[] {
  const features = new Map(data.features.map((f) => [f._id, f.title]));
  return data.proposals.map((task) => ({
    key: task._id,
    name: task.proposer?.name ?? "?",
    title: task.title,
    detail: features.get(task.featureId) ?? "",
    aside: task.status === "proposed" ? "Waiting" : TASK_STATUS_LABELS[task.status],
    onPress: () => onOpen(task._id),
  }));
}
