import type { FunctionReturnType } from "convex/server";

import type { api } from "@convex/_generated/api";
import {
  addDays,
  calendarDaysBetween,
  endOfDayGmt,
  formatDeadline,
  shortDay,
  toDateOnly,
} from "@convex/lib/dates";
import { isPointDone } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import type { Line } from "@/components/ui/line-list";
import { symbols } from "@/components/ui/sym";

export type TalksHome = FunctionReturnType<typeof api.talks.home>;
export type TalkPoint = TalksHome["points"][number];

/** Nobody has touched it for this long: its age turns red. */
const FORGOTTEN_AFTER_DAYS = 14;

/** "Today", "Yesterday", else "Mon 21 Dec". */
export function talkDay(date: string, now: number): string {
  const today = toDateOnly(now);
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return shortDay(endOfDayGmt(date) ?? now, now);
}

/** How long since it first came up: "Today", "1 day", "8 days", "3 weeks". */
function age(days: number): string {
  if (days <= 0) return "Today";
  if (days < 14) return days === 1 ? "1 day" : `${days} days`;
  return `${Math.floor(days / 7)} weeks`;
}

/** What has become of a point, in a few words. */
function standing(point: TalkPoint, now: number): string {
  const { status, task, note, settler, forUser, shared } = point;
  if (status === "decided") return `Decided: ${note ?? ""}`;
  if (status === "dropped") return `Dropped by ${firstName(settler?.name)}`;
  if (status === "done" && shared !== null) return `Done by all ${shared.total}`;
  if (status === "done") return task?.owner ? `Done by ${firstName(task.owner.name)}` : "Done";
  if (task !== null) {
    if (task.status === "proposed") return "An admin has to approve the task";
    // A task for each of several people: how many are done, and when they're due.
    if (shared !== null) {
      const due =
        task.deadline === undefined
          ? ""
          : `. ${task.deadline < now ? "Was due" : "Due"} ${formatDeadline(task.deadline, now)}`;
      return `${shared.done} of ${shared.total} done${due}`;
    }
    const who = firstName(task.owner?.name);
    if (task.status === "submitted" || task.status === "in_peer_review") {
      return `${who} finished it. Being checked`;
    }
    if (task.status === "blocked") return `${who} is stuck`;
    return task.deadline === undefined
      ? `${who} is on it`
      : `${who}. ${task.deadline < now ? "Was due" : "Due"} ${formatDeadline(task.deadline, now)}`;
  }
  return forUser === null
    ? "Everyone. Nobody has it yet"
    : `${firstName(forUser.name)}. Not started`;
}

/** A point as a row: whose it is, what it is, what's become of it, and how long it has waited. */
export function pointLine(point: TalkPoint, now: number, onPress: () => void): Line {
  const isDone = isPointDone(point.status);
  const days = calendarDaysBetween(endOfDayGmt(point.firstDate) ?? now, now);
  const who = point.shared !== null ? null : (point.task?.owner ?? point.forUser);
  return {
    key: point._id,
    name: who?.name ?? "Everyone",
    symbol: isDone
      ? point.status === "dropped"
        ? symbols.close
        : symbols.check
      : who === null
        ? symbols.people
        : undefined,
    title: point.text,
    detail: standing(point, now),
    aside: isDone ? undefined : age(days),
    isLate: !isDone && point.task === null && days >= FORGOTTEN_AFTER_DAYS,
    onPress,
  };
}

/** A talk as a row: how much of it is done. */
export function talkLine(talk: TalksHome["talks"][number], now: number, onPress: () => void): Line {
  const left = talk.total - talk.done;
  return {
    key: talk._id,
    name: talk.title,
    percent: talk.total === 0 ? 100 : Math.floor((talk.done / talk.total) * 100),
    title: talk.title,
    detail:
      left === 0
        ? "Everything is done"
        : talk.done === 0
          ? `${left} not done`
          : `${left} of ${talk.total} not done`,
    aside: talkDay(talk.date, now),
    onPress,
  };
}
