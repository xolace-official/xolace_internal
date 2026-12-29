import { relativeDay } from "@convex/lib/dates";
import type { TaskView } from "@convex/lib/views";

import type { Line } from "@/components/ui/line-list";
import { TASK_STATUS_LABELS } from "@/constants/labels";

import { isOverdue, type BoardGroup } from "./board-stats";

export const firstName = (name: string | undefined): string => name?.split(" ")[0] ?? "Nobody yet";

export const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** Tasks as plain rows: "Kojo, in progress", with "3 days late" or "Tomorrow" on the right. */
export function taskLines(
  groups: readonly BoardGroup[],
  now: number,
  onOpen: (taskId: string) => void,
  /** On one person's page: how far each task is, not whose it is. */
  isOnePerson = false
): Line[] {
  const when = (task: TaskView) =>
    task.status === "verified"
      ? "Done"
      : task.deadline === undefined
        ? undefined
        : capital(relativeDay(task.deadline, now));
  return (
    groups
      .flatMap((group) => group.tasks)
      // Soonest (or latest late) first, finished work last.
      .sort(
        (a, b) =>
          Number(a.status === "verified") - Number(b.status === "verified") ||
          (a.deadline ?? Infinity) - (b.deadline ?? Infinity)
      )
      .map((task) => ({
        key: task._id,
        name: task.owner?.name ?? "?",
        title: task.title,
        percent: isOnePerson ? (task.status === "verified" ? 100 : task.progress) : undefined,
        detail: isOnePerson
          ? TASK_STATUS_LABELS[task.status]
          : `${firstName(task.owner?.name)}, ${TASK_STATUS_LABELS[task.status].toLowerCase()}`,
        aside: when(task),
        isLate: isOverdue(task, now),
        onPress: () => onOpen(task._id),
      }))
  );
}

/** Short words for the right of a row; the task's page says it in full. */
const SHORT_STATUS: Record<TaskView["status"], string> = {
  ...TASK_STATUS_LABELS,
  changes_requested: "Changes",
  in_peer_review: "In review",
  submitted: "In review",
  verified: "Done",
};

/** One feature's tasks: whose each one is, and how it stands on the right. Finished ones last. */
export function featureTaskLines(
  tasks: readonly TaskView[],
  now: number,
  onOpen: (taskId: string) => void
): Line[] {
  return [...tasks]
    .sort((a, b) => Number(a.status === "verified") - Number(b.status === "verified"))
    .map((task) => {
      const isLate = isOverdue(task, now);
      return {
        key: task._id,
        name: task.owner?.name ?? "?",
        title: task.title,
        detail: firstName(task.owner?.name),
        aside: isLate ? "Late" : SHORT_STATUS[task.status],
        isLate: isLate || task.status === "blocked",
        onPress: () => onOpen(task._id),
      };
    });
}
