import type { FunctionReturnType } from "convex/server";

import type { api } from "@convex/_generated/api";
import { calendarDaysBetween } from "@convex/lib/dates";

export type TeamRow = FunctionReturnType<typeof api.teams.list>[number];

/** How the email to a team's invited head is doing: "Emailed 2 days ago". */
export function invitedWords(invited: NonNullable<TeamRow["invited"]>, now: number): string {
  if (invited.expiresAt < now) return "The email has expired";
  if (invited.emailStatus === "sending") return "Emailing…";
  if (invited.emailStatus !== "sent") return "The email didn't go";
  const days = Math.max(0, calendarDaysBetween(invited.emailedAt, now));
  return `Emailed ${days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`}`;
}

export const peopleCount = (n: number): string => `${n} ${n === 1 ? "person" : "people"}`;
