import type { FunctionReturnType } from "convex/server";

import type { api } from "@convex/_generated/api";
import { toDateOnly } from "@convex/lib/dates";

import { TASK_STATUS_LABELS } from "@/constants/labels";

/** Your data as plain text, to read or keep anywhere. */
export function dataAsText(data: FunctionReturnType<typeof api.account.myData>): string {
  const part = (title: string, lines: string[]) =>
    [title.toUpperCase(), ...(lines.length === 0 ? ["None"] : lines)].join("\n");
  return [
    part("My details", [
      `Name: ${data.name}`,
      `What I do: ${data.title}`,
      ...(data.about === "" ? [] : [`About me: ${data.about}`]),
      `Email: ${data.email}`,
      `Joined: ${toDateOnly(data.joinedAt)}`,
    ]),
    part(
      "My tasks",
      data.tasks.map(
        (task) =>
          `${task.title}: ${TASK_STATUS_LABELS[task.status]}, ${task.progress}%${
            task.deadline === undefined ? "" : `, due ${toDateOnly(task.deadline)}`
          }`
      )
    ),
    part(
      "From talks, for me",
      data.points.map((point) => `${point.date}: ${point.text}`)
    ),
    part(
      "My daily logs",
      data.logs.map((log) =>
        [
          log.date,
          `Done: ${log.done}`,
          ...(log.next ? [`Next: ${log.next}`] : []),
          ...(log.blockers ? [`Stuck on: ${log.blockers}`] : []),
        ].join("\n")
      )
    ),
  ].join("\n\n");
}
