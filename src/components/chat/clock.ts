import { calendarDaysBetween, formatDeadline } from "@convex/lib/dates";

const two = (n: number) => String(n).padStart(2, "0");

/** The time on a message, by the phone's own clock: "14:48". */
export function clock(at: number): string {
  const date = new Date(at);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** How long a voice note is, or how far in: "0:07". */
export function length(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${two(whole % 60)}`;
}

/** The phone's own day, for the date helpers, which count in GMT: it has to agree with `clock`. */
const here = (at: number) => at - new Date(at).getTimezoneOffset() * 60_000;

export const isSameDay = (a: number, b: number): boolean =>
  calendarDaysBetween(here(a), here(b)) === 0;

/** "Today", "Yesterday", then "Fri 9 Jan". */
export function dayName(at: number, now: number): string {
  const days = calendarDaysBetween(here(at), here(now));
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : formatDeadline(here(at), here(now));
}

/** In the list of chats: the time today, then the day. */
export const shortWhen = (at: number, now: number): string =>
  isSameDay(at, now) ? clock(at) : dayName(at, now);

/** Under someone's name in a chat with them: "last seen today at 14:48". */
export function lastSeen(at: number, now: number): string {
  return `last seen ${dayName(at, now).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase())} at ${clock(at)}`;
}

/** A file's size: "840 KB", "2.4 MB". */
export function size(bytes: number): string {
  const kb = bytes / 1024;
  return kb < 1000 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
}
