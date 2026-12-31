import { calendarDaysBetween, formatDeadline, shortDay } from "@convex/lib/dates";
import type { TaskView } from "@convex/lib/views";

import { isOverdue, type BoardGroup } from "@/components/board/board-stats";
import { capital } from "@/components/board/task-lines";
import type { Line } from "@/components/ui/line-list";
import { symbols } from "@/components/ui/sym";

import { hasLiveCode } from "./invite-actions";
import type { PendingInvite, TeamPerson } from "./use-people-page";

/** "today", "tomorrow", "Fri" within the week, else "9 Jan". */
function dueWord(deadline: number, now: number): string {
  const days = calendarDaysBetween(now, deadline);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return days < 7 ? shortDay(deadline, now).slice(0, 3) : formatDeadline(deadline, now);
}

/** What someone has right now: "3 tasks, 1 late", "1 task, late", "1 task, due Fri", "Nothing right now". */
function load(tasks: readonly TaskView[], now: number): { words: string; isLate: boolean } {
  if (tasks.length === 0) return { words: "Nothing right now", isLate: false };
  const count = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;
  const late = tasks.filter((task) => isOverdue(task, now)).length;
  if (late > 0) {
    return { words: `${count}, ${late === tasks.length ? "" : `${late} `}late`, isLate: true };
  }
  const next = Math.min(...tasks.map((task) => task.deadline ?? Infinity));
  return {
    words: next === Infinity ? count : `${count}, due ${dueWord(next, now)}`,
    isLate: false,
  };
}

const about = (person: TeamPerson, headId: string | null): string => {
  const role = person._id === headId ? "head" : person.role === "admin" ? "admin" : "";
  return capital([person.title, role].filter(Boolean).join(", ") || "member");
};

/** The team as rows, you first: who they are, and what they have now (the Board's open tasks). */
export function teamLines(
  people: readonly TeamPerson[],
  groups: readonly BoardGroup[],
  {
    myId,
    headId,
    now,
    onOpen,
  }: {
    myId: string;
    headId: string | null;
    now: number;
    onOpen: (person: TeamPerson) => void;
  }
): Line[] {
  const open = groups.flatMap((group) => group.tasks).filter((task) => task.status !== "verified");
  return [...people]
    .sort((a, b) => Number(b._id === myId) - Number(a._id === myId))
    .map((person) => {
      const { words, isLate } = load(
        open.filter((task) => task.ownerId === person._id),
        now
      );
      return {
        key: person._id,
        name: person.name,
        title: person._id === myId ? "You" : person.name,
        detail: about(person, headId),
        aside: words,
        isLate,
        onPress: () => onOpen(person),
      };
    });
}

/** A whole team, for whoever runs Cadence: its head first, anyone switched off last. */
export function memberLines(
  people: readonly TeamPerson[],
  headId: string | null,
  onOpen: (person: TeamPerson) => void
): Line[] {
  const place = (person: TeamPerson) =>
    person._id === headId ? 0 : person.isActive ? 1 : person.isDeleted ? 3 : 2;
  return [...people]
    .sort((a, b) => place(a) - place(b))
    .map((person) =>
      person.isActive
        ? {
            key: person._id,
            name: person.name,
            title: person.name,
            detail: about(person, headId),
            onPress: () => onOpen(person),
          }
        : goneLine(person, onOpen)
    );
}

/** People who were deactivated, then the ones who deleted their account, as rows. */
export function goneLines(
  people: readonly TeamPerson[],
  onOpen: (person: TeamPerson) => void
): Line[] {
  return [...people]
    .sort((a, b) => Number(a.isDeleted) - Number(b.isDeleted))
    .map((person) => goneLine(person, onOpen));
}

/** Someone who can't get in. Whoever deleted their account is greyed out: there's no page to open. */
function goneLine(person: TeamPerson, onOpen: (person: TeamPerson) => void): Line {
  return {
    key: person._id,
    name: person.name,
    title: person.name,
    detail: about(person, null),
    aside: person.isDeleted ? "Deleted" : "Deactivated",
    onPress: person.isDeleted ? undefined : () => onOpen(person),
  };
}

/** An invite nobody has used yet: what it's for, and how long its code works. */
export function inviteLine(invite: PendingInvite, now: number, onPress: () => void): Line {
  const isLive = hasLiveCode(invite, now);
  return {
    key: invite._id,
    name: invite.email,
    symbol: symbols.invite,
    title: invite.email,
    detail: invite.title === "" ? "Invited" : `Invited as ${invite.title}`,
    aside:
      isLive && invite.expiresAt !== undefined
        ? `Until ${formatDeadline(invite.expiresAt, now)}`
        : "Needs a code",
    isLate: !isLive,
    onPress,
  };
}
