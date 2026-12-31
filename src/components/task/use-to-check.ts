import { useQuery } from "convex/react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatDeadline } from "@convex/lib/dates";

import { timeShort } from "@/components/activity/describe";
import { firstName } from "@/components/board/task-lines";
import type { Line } from "@/components/ui/line-list";
import { useCan } from "@/lib/use-can";

/** What a row in To check asks of you; tapping it opens the card that answers it. */
export type ToAnswer =
  | { kind: "review" | "extension" | "idea"; taskId: Id<"tasks"> }
  | { kind: "live"; featureId: Id<"features">; title: string };

export type ToCheckItem = Omit<Line, "onPress"> & { answer: ToAnswer };

/**
 * Everything that waits for your answer, longest waiting first (Tasks, To check, and the tab's
 * dot): finished work, code to review and requests for more time; for whoever makes tasks, new
 * ideas too and, last, for whoever changes them, features ready to go live. Undefined while any of it loads.
 */
export function useToCheck(now: number): ToCheckItem[] | undefined {
  const canAnswer = useCan("work", "do");
  const canShip = useCan("work", "edit");
  const reviews = useQuery(api.reviews.waiting);
  const extensions = useQuery(api.extensions.pending);
  const ideas = useQuery(api.tasks.proposals, canAnswer ? {} : "skip");
  const features = useQuery(api.features.list, canShip ? {} : "skip");
  if (reviews === undefined || extensions === undefined) return undefined;
  if (canAnswer && ideas === undefined) return undefined;
  if (canShip && features === undefined) return undefined;

  const rows = [
    ...reviews.verifications.map(({ review, task }) => ({
      id: review._id,
      since: review._creationTime,
      person: task.owner?.name,
      task,
      kind: "review" as const,
      detail: `${firstName(task.owner?.name)} finished it. Check it`,
    })),
    ...reviews.peerReviews.map(({ review, task }) => ({
      id: review._id,
      since: review._creationTime,
      person: task.owner?.name,
      task,
      kind: "review" as const,
      detail: `${firstName(task.owner?.name)} wants a code review`,
    })),
    ...extensions
      .filter((item) => item.canDecide)
      .map(({ request, task }) => ({
        id: request._id,
        since: request._creationTime,
        person: request.requester?.name,
        task,
        kind: "extension" as const,
        detail: `${firstName(request.requester?.name)} wants until ${formatDeadline(
          request.requestedDeadline,
          now
        )}`,
      })),
    ...(ideas?.proposals ?? []).map((task) => ({
      id: task._id,
      since: task._creationTime,
      person: task.proposer?.name,
      task,
      kind: "idea" as const,
      detail: `${firstName(task.proposer?.name)} has a new idea`,
    })),
  ].sort((a, b) => a.since - b.since);

  return [
    ...rows.map((row) => ({
      key: row.id,
      name: row.person ?? "?",
      title: row.task.title,
      detail: row.detail,
      aside: timeShort(row.since, now),
      answer: { kind: row.kind, taskId: row.task._id },
    })),
    ...(features ?? [])
      // An idea still waiting on it comes first (it's in this list too): then it can go live.
      .filter(
        (feature) =>
          feature.status === "internal_testing" &&
          ideas?.proposals.some((idea) => idea.featureId === feature._id) !== true
      )
      .map((feature) => ({
        key: feature._id,
        name: feature.title,
        percent: 100,
        title: feature.title,
        detail: "All done. Ready to go live",
        answer: { kind: "live" as const, featureId: feature._id, title: feature.title },
      })),
  ];
}
