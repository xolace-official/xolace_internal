import type {
  Reaction,
  ExtensionType,
  FeatureStatus,
  LiveTaskStatus,
  Role,
  TaskKind,
  TaskPriority,
  TaskStatus,
} from "@convex/lib/validators";

// Display labels for stored enum values. `Record<...>` makes TypeScript flag a missing
// label whenever a value is added to convex/lib/validators.ts.

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  member: "Member",
};

export const FEATURE_STATUS_LABELS: Record<FeatureStatus, string> = {
  planned: "Planned",
  in_progress: "In progress",
  internal_testing: "Internal testing",
  shipped: "Shipped",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  proposed: "Idea",
  declined: "Declined",
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  in_peer_review: "In code review",
  submitted: "Being checked",
  verified: "Done",
  changes_requested: "Changes asked for",
};

/** Board filter order: the workflow from start to finish. */
export const LIVE_STATUS_ORDER: readonly LiveTaskStatus[] = [
  "todo",
  "in_progress",
  "blocked",
  "changes_requested",
  "in_peer_review",
  "submitted",
  "verified",
];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};
export const PRIORITY_ORDER: readonly TaskPriority[] = ["urgent", "high", "medium", "low"];

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  code: "Code",
  design: "Design",
  content: "Content",
  operations: "Operations",
  other: "Something else",
};
export const KIND_ORDER: readonly TaskKind[] = ["code", "design", "content", "operations", "other"];

export const EXTENSION_TYPE_LABELS: Record<ExtensionType, string> = {
  scope_change: "The work grew",
  other: "Something else",
};

/** What someone is on the team: its head, an admin or a member. */
export function roleLabel(
  person: { _id: string; role: Role },
  team: { headId: string | null } | null
): string {
  return team !== null && team.headId === person._id ? "Head" : ROLE_LABELS[person.role];
}

/** A quick answer to feedback: the picture, and what it says aloud. */
export const REACTION_LABELS: Record<Reaction, { emoji: string; label: string }> = {
  like: { emoji: "👍", label: "Good idea" },
  love: { emoji: "❤️", label: "Love it" },
  thanks: { emoji: "🙏", label: "Thank you" },
  seen: { emoji: "👀", label: "Looking into it" },
  done: { emoji: "✅", label: "Done" },
};
