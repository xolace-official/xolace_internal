import type { FunctionReturnType } from "convex/server";

import type { api } from "@convex/_generated/api";
import {
  calendarDaysBetween,
  endOfDayGmt,
  formatDeadline,
  longDate,
  shortDay,
} from "@convex/lib/dates";
import { ACCESS_AREAS, type AccessArea } from "@convex/lib/access";
import type { ExtensionType, FeatureStatus, Role, TaskStatus } from "@convex/lib/validators";

import { ACCESS_WORDS } from "@/components/people/access-words";
import { clock, hoursLabel } from "@/components/team-rules/rules";
import {
  EXTENSION_TYPE_LABELS,
  FEATURE_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/constants/labels";

export type ActivityItem = FunctionReturnType<typeof api.activity.forTask>[number];

/**
 * What tapping an entry opens: the talk for an entry about a talk; the feature for an entry about a feature (even one a task's change
 * moved, which also names that task), else the task, else the feature, else nothing.
 */
export function entryTarget(
  item: ActivityItem
): { kind: "task" | "feature" | "talk"; id: string } | null {
  if (item.entityType === "talk") return { kind: "talk", id: item.entityId };
  if (item.entityType === "feature" && item.feature !== null) {
    return { kind: "feature", id: item.feature._id };
  }
  if (item.task !== null) return { kind: "task", id: item.task._id };
  if (item.feature !== null) return { kind: "feature", id: item.feature._id };
  return null;
}

/** One activity entry as words: "Kofi" + "moved it to In progress at 40%", and what they wrote. */
export type Described = {
  /** Who did it: their name, or "Cadence" for the app itself (e.g. flagging a task overdue). */
  who: string;
  /** The rest of the sentence. */
  what: string;
  /** Words they wrote (a comment, a note, a reason), shown as a quote under the sentence. */
  quote?: string;
  /** How it looks: a comment bubble, a warning (overdue, late), or a plain line. */
  tone: "comment" | "warning" | "good" | "plain";
};

const TEAM_FIELDS: Record<string, string> = {
  name: "name",
  about: "line about it",
  phone: "phone",
  email: "email",
  domain: "email domain",
};

/** What was done to the team itself, after who did it. Also on the head's own list (Your team). */
export function teamWords(action: string, given: unknown): string {
  const after = record(given);
  switch (action) {
    case "team.created":
      return "created your team";
    case "team.set_up":
      return "finished setting up the team";
    case "team.updated": {
      const parts = Object.keys(after).map((key) => TEAM_FIELDS[key] ?? key);
      return `changed the team's ${list(parts)}${text(after.name) ? ` to ${String(after.name)}` : ""}`;
    }
    case "team.logo_changed":
      return "changed the team's logo";
    case "team.logo_removed":
      return "removed the team's logo";
    case "team.paused":
      return "paused the team";
    case "team.started":
      return "started the team again";
    case "team.closing":
      return `is closing the team${typeof after.closesAt === "number" ? `, for good on ${longDate(after.closesAt)}` : ""}`;
    case "team.head_changed":
      return `made ${text(after.name) ?? "someone"} the head of the team`;
    default:
      return action.replace(/[._]/g, " ");
  }
}

/** A level as an entry holds it, in words; empty for one this version doesn't know. */
function accessLabel(area: AccessArea, level: unknown): string {
  const levels: Record<string, { label: string }> = ACCESS_WORDS[area].levels;
  return levels[String(level)]?.label ?? "";
}

const SETTING_NAMES: Record<string, string> = {
  adminTaskReviewer: "who checks an admin's work",
  morningDigestTime: "the morning summary time",
  dailyLogReminderTime: "the log reminder time",
  timeZone: "the team time zone",
  extensionLateWindowHours: "when more time counts as late",
};

const PLAN_FIELDS: Record<string, string> = {
  title: "title",
  description: "description",
  kind: "type",
  acceptanceCriteria: "what done means",
  ownerId: "owner",
  peerReviewerId: "code reviewer",
  alsoReviewerIds: "other code reviewers",
  deadline: "deadline",
  priority: "priority",
  expectedResult: "expected result",
  sourceNote: "source note",
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}
function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function status(value: unknown): string {
  return typeof value === "string" && value in TASK_STATUS_LABELS
    ? TASK_STATUS_LABELS[value as TaskStatus]
    : "a new status";
}
function settingValue(key: string, value: unknown): string {
  if (key === "morningDigestTime" || key === "dailyLogReminderTime") return clock(value);
  if (key === "extensionLateWindowHours" && typeof value === "number") return hoursLabel(value);
  const ref = record(value);
  if (typeof ref.email === "string") {
    // Members don't see the email of someone who hasn't joined (the server leaves it empty).
    return ref.email !== "" ? ref.email : "someone who hasn't joined yet";
  }
  return typeof value === "string" ? value.replace(/_/g, " ") : "a new value";
}
/** When, for the right of a row: "now", "5m", "3h", "Yesterday", "Sun", then "8 Nov". */
export function timeShort(ms: number, now: number): string {
  const minutes = Math.floor((now - ms) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const days = calendarDaysBetween(ms, now);
  if (days <= 0 || minutes < 6 * 60) return `${Math.floor(minutes / 60)}h`;
  if (days === 1) return "Yesterday";
  // "Sun" within the week, then "8 Nov".
  return days < 7 ? (shortDay(ms, now).split(" ")[0] ?? "") : formatDeadline(ms, now);
}

/** A log's day ("2026-11-12") as "Wed 12 Nov"; "a day" if it isn't one. */
function logDay(date: unknown, now: number): string {
  const ms = typeof date === "string" ? endOfDayGmt(date) : null;
  return ms === null ? "a day" : shortDay(ms, now);
}

function list(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * Turns an activity entry into a sentence. On a task's own page (`inTask`) the task is "it";
 * in the team feed it's named. `now` sets whether dates show their year.
 */
export function describeActivity(
  item: ActivityItem,
  { inTask, now }: { inTask: boolean; now: number }
): Described {
  const before = record(item.before);
  const after = record(item.after);
  const who = item.actor?.name ?? "Cadence";
  const it = inTask ? "it" : (item.task?.title ?? "a task");
  const day = (ms: unknown) => (typeof ms === "number" ? shortDay(ms, now) : "a new date");
  const plain = (what: string, quote?: string): Described => ({ who, what, quote, tone: "plain" });

  switch (item.action) {
    case "task.created":
      return plain(
        `created ${inTask ? "this task" : it}${item.person !== null ? ` for ${item.person.name}` : ""}`
      );
    case "task.proposed":
      return plain(inTask ? "had this idea" : `had an idea: ${it}`);
    case "task.proposal_approved":
      return { who, what: `approved ${inTask ? "the idea" : it}`, tone: "good" };
    case "task.proposal_declined":
      return plain(`declined ${inTask ? "the idea" : it}`, text(after.declineReason));
    case "task.updated": {
      // A deadline move is named with its dates; the other changes are listed after it.
      const others = Object.keys(after)
        .filter((k) => k !== "deadline")
        .map((k) => PLAN_FIELDS[k] ?? k);
      if (after.deadline !== undefined && before.deadline !== undefined) {
        const its = inTask ? "its" : `${it}'s`;
        const why =
          typeof after.deadlineChangeType === "string"
            ? ` (${(EXTENSION_TYPE_LABELS[after.deadlineChangeType as ExtensionType] ?? "Other").toLowerCase()})`
            : "";
        const also = others.filter((o) => o !== "deadlineChangeType" && o !== "countsAsLate");
        const rest = also.length > 0 ? ` and changed the ${list(also)}` : "";
        const late = after.countsAsLate === true ? ". It counts as late" : "";
        return {
          who,
          what: `moved ${its} deadline from ${day(before.deadline)} to ${day(after.deadline)}${why}${rest}${late}`,
          tone: after.countsAsLate === true ? "warning" : "plain",
        };
      }
      return plain(`edited ${it}${others.length > 0 ? `: ${list(others)}` : ""}`);
    }
    case "task.update_posted": {
      const moved = before.status !== after.status;
      const progress = num(after.progress);
      const progressed = num(before.progress) !== progress && progress !== undefined;
      const note = text(after.note);
      let what: string;
      if (moved) {
        what =
          after.status === "blocked"
            ? `marked ${it} blocked`
            : `moved ${it} to ${status(after.status)}`;
        if (progressed) what += ` at ${progress}%`;
      } else if (progressed) {
        what = `set ${it} to ${progress}%`;
      } else {
        what = `posted an update on ${it}`;
      }
      return { who, what, quote: note, tone: after.status === "blocked" ? "warning" : "plain" };
    }
    case "task.became_overdue":
      return {
        who: "Cadence",
        what: `marked ${it} late: its deadline passed`,
        tone: "warning",
      };
    case "task.peer_review_requested":
      return plain(`asked for a code review on ${it}`, text(after.note));
    case "task.peer_review_approved":
      return {
        who,
        what: inTask ? "approved the code" : `approved the code on ${it}`,
        quote: text(after.note),
        tone: "good",
      };
    case "task.peer_review_changes_requested":
      return {
        who,
        what: `sent ${it} back after the code review`,
        quote: text(after.note),
        tone: "warning",
      };
    case "task.submitted":
      return plain(`finished ${it} and asked for a check`, text(after.note));
    case "task.verified":
      return { who, what: `checked ${it}: it's done`, quote: text(after.note), tone: "good" };
    case "task.changes_requested":
      return { who, what: `asked for changes on ${it}`, quote: text(after.note), tone: "warning" };
    case "task.review_withdrawn":
      return plain(
        `took ${it} back from ${after.stage === "peer_review" ? "code review" : "being checked"}`
      );
    case "feature.status_changed": {
      const stage =
        typeof after.status === "string" && after.status in FEATURE_STATUS_LABELS
          ? FEATURE_STATUS_LABELS[after.status as FeatureStatus]
          : "a new stage";
      return {
        who: "Cadence",
        what: `moved ${item.feature?.title ?? "a feature"} to ${stage}`,
        tone: after.status === "internal_testing" ? "good" : "plain",
      };
    }
    case "feature.shipped":
      return { who, what: `marked ${item.feature?.title ?? "a feature"} as live`, tone: "good" };
    case "comment.added":
      return {
        who,
        what: inTask ? "commented" : `commented on ${it}`,
        quote: text(after.body),
        tone: "comment",
      };
    case "extension.requested": {
      const type = EXTENSION_TYPE_LABELS[after.type as ExtensionType] ?? "Other";
      const past = after.beyondFeatureDeadline === true ? ", past the feature's deadline" : "";
      return plain(
        `asked for more time on ${it}: until ${day(after.requestedDeadline)} (${type.toLowerCase()}${past})`,
        text(after.reason)
      );
    }
    case "extension.approved":
      return {
        who,
        what: `gave ${it} more time: now due ${day(after.deadline)}${after.countsAsLate === true ? ". It counts as late" : ""}`,
        quote: text(after.note),
        tone: after.countsAsLate === true ? "warning" : "good",
      };
    case "extension.declined":
      return plain(`said no to more time on ${it}`, text(after.note));
    case "extension.withdrawn":
      return plain(`withdrew their request for more time on ${it}`);
    case "extension.closed":
      // Why it closed is saved with it ("The task moved to a new owner.", "The task was verified.").
      return plain(`closed the request for more time on ${it}`, text(after.note));
    case "feature.created":
      return plain(`created the feature ${item.feature?.title ?? text(after.title) ?? ""}`.trim());
    case "feature.updated":
      return plain(`edited the feature ${item.feature?.title ?? ""}`.trim());
    case "feature.deadline_extended":
      return plain(
        `moved ${item.feature !== null ? `${item.feature.title}'s` : "the feature's"} deadline to ${day(after.deadline)}`
      );
    case "user.signed_up":
      return { who, what: "joined Cadence", tone: "good" };
    case "user.profile_changed": {
      const parts = [
        ...("name" in after ? ["name"] : []),
        ...("title" in after ? ["title"] : []),
        ...("about" in after ? ["line about themselves"] : []),
      ];
      return plain(
        `changed their ${parts.join(" and ") || "details"}`,
        text(after.name) ?? text(after.title) ?? text(after.about)
      );
    }
    case "user.picture_changed":
      return plain("changed their picture");
    case "user.picture_removed":
      return plain("removed their picture");
    case "user.suggestion_sent":
      return plain("sent a suggestion", text(after.text));
    case "user.feedback_reacted":
      return plain(after.as === "" ? "took back a reaction to feedback" : "reacted to feedback");
    case "user.feedback_replied":
      return { ...plain("replied to feedback", text(after.text)), tone: "comment" };
    case "user.problem_reported":
      return {
        who,
        what: `reported a problem (${[after.phone, after.version && `version ${String(after.version)}`].filter(Boolean).join(", ")})`,
        quote: text(after.text),
        tone: "warning",
      };
    case "user.role_changed": {
      const role = after.role as Role | undefined;
      const person = item.person?.name ?? "someone";
      return plain(`made ${person} ${role === "admin" ? "an admin" : "a member"}`);
    }
    case "user.access_changed": {
      const parts = ACCESS_AREAS.filter((area) => text(after[area]) !== undefined).map(
        (area) => `${ACCESS_WORDS[area].title}: ${accessLabel(area, after[area])}`
      );
      return plain(`changed what ${item.person?.name ?? "someone"} can do`, parts.join("\n"));
    }
    case "user.deactivated":
      if (after.deletesAt !== undefined) return plain("deleted their account");
      return plain(`deactivated ${item.person?.name ?? "someone"}`);
    case "user.reactivated":
      if (item.person !== null && item.person?._id === item.actor?._id) {
        return plain("kept their account after all");
      }
      return plain(`reactivated ${item.person?.name ?? "someone"}`);
    // Admins only (the feed hides these from members); never the code itself.
    case "user.password_reset_issued":
      // Emailed, or from the command line: nobody handed it over.
      return plain(
        after.source === "email"
          ? `emailed ${item.person?.name ?? "someone"} a password reset code`
          : `gave ${item.person?.name ?? "someone"} a password reset code`
      );
    case "user.email_confirmed":
      return plain("confirmed their email");
    case "user.password_changed":
      return plain("changed their password");
    case "user.signed_out_elsewhere":
      return plain("signed out their other phones");
    case "user.password_reset":
      return plain("reset their password with a code");
    case "invite.created":
      return plain(
        `invited ${text(after.email) ?? "someone"}${text(after.title) ? ` as ${String(after.title)}` : ""}`
      );
    case "invite.code_renewed":
      return plain("made a new invite code");
    case "invite.revoked":
      return plain(`revoked the invite for ${text(before.email) ?? "someone"}`);
    case "dailyLog.written":
      return plain(
        `wrote their ${after.isWeekend === true ? "weekend line" : "log"} for ${logDay(after.date, now)}`
      );
    case "dailyLog.edited":
      return plain(`edited their log for ${logDay(after.date, now)}`);
    case "dailyLog.missed":
      return plain(
        `recorded no log from ${item.person?.name ?? "someone"} on ${logDay(after.date, now)}`
      );
    case "chat.made":
      return plain(`made the group ${text(after.name) ?? ""}`.trim());
    case "chat.people_added": {
      const added = Array.isArray(after.people) ? after.people.map(String).join(", ") : "people";
      return plain(`added ${added} to ${text(after.name) ?? "a group"}`);
    }
    case "chat.person_removed":
      return plain(
        `took ${text(after.person) ?? "someone"} out of ${text(after.name) ?? "a group"}`
      );
    case "chat.person_left":
      return plain(`left the group ${text(after.name) ?? ""}`.trim());
    case "chat.renamed":
      return plain(`renamed the chat ${text(after.was) ?? ""} to ${text(after.name) ?? ""}`);
    case "chat.picture_changed":
      return plain(
        `${after.isRemoved === true ? "removed" : "changed"} the picture of the chat ${text(after.name) ?? ""}`
      );
    case "talk.created": {
      const count = Array.isArray(after.points) ? after.points.length : 0;
      return plain(
        `wrote down ${text(after.title) ?? "a talk"}${count > 0 ? `: ${count} new ${count === 1 ? "thing" : "things"}` : ""}`
      );
    }
    case "talk.point_added":
      return plain(`added to ${text(after.title) ?? "a talk"}`, text(after.text));
    case "talk.point_task":
      return plain(inTask ? "took this from a talk" : `made a task from a talk: ${it}`);
    case "talk.point_decided":
      return {
        who,
        what: `wrote down a decision on ${text(after.text) ?? "something you talked about"}`,
        quote: text(after.note),
        tone: "good",
      };
    case "talk.point_dropped":
      return plain(`dropped ${text(after.text) ?? "something you talked about"}`, text(after.note));
    case "talk.point_reopened":
      return plain(`put ${text(after.text) ?? "something you talked about"} back on the list`);
    case "setting.created":
    case "setting.updated": {
      const name = SETTING_NAMES[item.entityId] ?? "a team rule";
      return plain(`set ${name} to ${settingValue(item.entityId, item.after)}`);
    }
    case "user.super_admin_given":
      return plain(`put ${item.person?.name ?? "someone"} in charge of Cadence`);
    case "user.super_admin_taken":
      return plain(`took ${item.person?.name ?? "someone"} off running Cadence`);
    case "team.created":
      // Whoever runs Cadence did it, so it is said from the team's side.
      return { who: "Your team", what: "was created on Cadence", tone: "plain" };
    case "team.updated":
    case "team.logo_changed":
    case "team.logo_removed":
    case "team.set_up":
    case "team.paused":
    case "team.started":
    case "team.closing":
    case "team.head_changed":
      return plain(teamWords(item.action, after));
    default:
      return plain(item.action.replace(/[._]/g, " "));
  }
}
