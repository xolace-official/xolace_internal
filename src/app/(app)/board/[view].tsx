import { useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";
import {
  calendarDaysBetween,
  endOfDayGmt,
  formatDeadline,
  longDay,
  shortDay,
  toDateOnly,
} from "@convex/lib/dates";

import { BOARD_LISTS, boardGroupsFor, isBoardListView } from "@/components/board/board-lists";
import { firstName, taskLines } from "@/components/board/task-lines";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { EmptyState } from "@/components/ui/empty-state";
import { LineList, type Line } from "@/components/ui/line-list";
import { useNow } from "@/lib/use-now";

/**
 * The tasks behind one of the Board's rows (overdue, due this week, or waiting for a decision) or
 * one of its days (a date, "YYYY-MM-DD"), as one plain list. Waiting holds tasks in review, then requests for more time, then proposals;
 * each opens its task, where it's decided.
 */
export default function BoardListScreen(): JSX.Element {
  const { view } = useLocalSearchParams<{ view: string }>();
  const router = useRouter();
  const now = useNow();
  const list = isBoardListView(view) ? BOARD_LISTS[view] : null;
  const day = endOfDayGmt(view);
  const known = list !== null || day !== null;
  const isWaiting = view === "waiting";

  const board = useQuery(api.tasks.board, known ? {} : "skip");
  const proposals = useQuery(api.tasks.proposals, isWaiting ? {} : "skip");
  const extensions = useQuery(api.extensions.pending, isWaiting ? {} : "skip");
  const openTask = (taskId: string) =>
    router.push({ pathname: "/tasks/[taskId]", params: { taskId } });

  if (!known) {
    return (
      <DetailPage title="Board">
        <PageNotFound message="This list doesn't exist." />
      </DetailPage>
    );
  }

  let lines: Line[] | undefined;
  if (board !== undefined && day !== null) {
    const due = board.map((group) => ({
      ...group,
      tasks: group.tasks.filter(
        (task) =>
          task.status !== "verified" &&
          task.deadline !== undefined &&
          toDateOnly(task.deadline) === view
      ),
    }));
    // The page says the day, so the rows do not.
    lines = taskLines(due, now, openTask).map((line) => ({ ...line, aside: undefined }));
  } else if (board !== undefined && (view === "overdue" || view === "due-this-week")) {
    lines = taskLines(boardGroupsFor(view, board, now), now, openTask);
  } else if (board !== undefined && proposals !== undefined && extensions !== undefined) {
    const inReview = board
      .flatMap((group) => group.tasks)
      .filter((task) => task.status === "in_peer_review" || task.status === "submitted");
    lines = [
      ...inReview.map((task) => ({
        key: task._id,
        name: task.owner?.name ?? "?",
        title: task.title,
        detail: `${firstName(task.owner?.name)}, ${
          task.status === "submitted" ? "ready to check" : "code to review"
        }`,
        onPress: () => openTask(task._id),
      })),
      ...extensions.map(({ request, task }) => ({
        key: request._id,
        name: request.requester?.name ?? "?",
        title: task.title,
        detail: `${firstName(request.requester?.name)}, wants until ${formatDeadline(
          request.requestedDeadline,
          now
        )}`,
        onPress: () => openTask(task._id),
      })),
      ...proposals.proposals.map((task) => ({
        key: task._id,
        name: task.proposer?.name ?? "?",
        title: task.title,
        detail: `${firstName(task.proposer?.name)}, new task idea`,
        onPress: () => openTask(task._id),
      })),
    ];
  }

  return (
    <DetailPage
      title={list?.title ?? dayTitle(day ?? now, now)}
      subtitle={day === null ? undefined : longDay(day)}
    >
      {lines === undefined ? (
        <PageLoading />
      ) : lines.length === 0 ? (
        <EmptyState
          fillsPage
          art={view === "waiting" || view === "overdue" ? "check" : "week"}
          title={list?.empty.title ?? "Nothing due"}
          text={list?.empty.text ?? "No task has to be done on this day."}
        />
      ) : (
        <LineList lines={lines} shown={7} empty="" />
      )}
    </DetailPage>
  );
}

/** "Today", "Tomorrow", else "Wed 30 Dec". */
function dayTitle(day: number, now: number): string {
  const away = calendarDaysBetween(now, day);
  return away === 0 ? "Today" : away === 1 ? "Tomorrow" : shortDay(day, now);
}
