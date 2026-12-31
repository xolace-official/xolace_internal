import { useMutation } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { JSX } from "react";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { EMPTY_TASK, TaskForm, toAlsoFor, toTaskPlan } from "@/components/planning/task-form";
import { useToast } from "@/components/ui/toast";
import { useCan } from "@/lib/use-can";

/** A live task from whoever can make them; an idea, to be answered, from the rest. */
export default function NewTaskScreen(): JSX.Element {
  // From a point in a talk: its words, and who it's for, are filled in, and the point follows
  // the task from then on.
  const { featureId, pointId, title, ownerId } = useLocalSearchParams<{
    featureId?: Id<"features">;
    pointId?: Id<"talkPoints">;
    title?: string;
    ownerId?: Id<"users">;
  }>();
  const canMake = useCan("work", "do");
  const createTask = useMutation(api.tasks.create);
  const proposeTask = useMutation(api.tasks.propose);
  const router = useRouter();
  const toast = useToast();

  return (
    <TaskForm
      mode={canMake ? "create" : "propose"}
      initial={{
        ...EMPTY_TASK,
        featureId: featureId ?? null,
        title: title ?? "",
        ownerIds: ownerId !== undefined ? [ownerId] : [],
      }}
      lockFeature={featureId !== undefined}
      onSubmit={async (values) => {
        if (values.featureId === null) return;
        const taskId = canMake
          ? await createTask({
              featureId: values.featureId,
              ...toTaskPlan(values),
              alsoFor: toAlsoFor(values),
              talkPointId: pointId,
            })
          : await proposeTask({
              featureId: values.featureId,
              title: values.title,
              description: values.description,
              kind: values.kind,
              acceptanceCriteria: values.acceptanceCriteria,
              priority: values.priority,
              talkPointId: pointId,
            });
        const count = values.ownerIds.length;
        toast(!canMake ? "Idea sent" : count > 1 ? `${count} tasks added` : "Task added");
        // Back to where it was opened (usually the feature page, to add the next task); the new
        // task is already in that list. Opened from a link, show the task instead.
        if (router.canGoBack()) router.back();
        else router.replace({ pathname: "/tasks/[taskId]", params: { taskId } });
      }}
    />
  );
}
