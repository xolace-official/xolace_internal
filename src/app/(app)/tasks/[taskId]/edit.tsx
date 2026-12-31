import { useMutation, useQuery } from "convex/react";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { FunctionReturnType } from "convex/server";
import { useState, type JSX } from "react";
import { Text } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { isPlanLocked } from "@convex/lib/validators";

import { OnlyIf } from "@/components/planning/only-if";
import { useToast } from "@/components/ui/toast";
import { NotFound } from "@/components/planning/not-found";
import { TaskForm, taskToFormValues, toAlsoFor, toTaskPlan } from "@/components/planning/task-form";
import { lockedNote } from "@/components/task/use-task-state";
import { Screen } from "@/components/screen";
import { ruleValue } from "@/components/team-rules/rules";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";
import { fonts, usePageColors } from "@/components/ui/theme";
import { FormSkeleton } from "@/components/ui/skeleton";

/** Edit a live task, or answer an idea (approving it completes its plan). */
export default function EditTaskScreen(): JSX.Element {
  const { taskId } = useLocalSearchParams<{ taskId: Id<"tasks"> }>();
  const data = useQuery(api.tasks.get, { taskId });
  const users = useQuery(api.users.list);

  if (data === undefined || users === undefined) {
    return (
      <Screen isForm title="Edit task">
        <FormSkeleton />
      </Screen>
    );
  }
  if (data === null) return <NotFound what="task" />;
  return <EditTask opened={data.task} users={users} />;
}

type Opened = NonNullable<FunctionReturnType<typeof api.tasks.get>>["task"];

/**
 * The form for the task as it was when it opened. Someone else approving the idea, or sending the task
 * to be checked, meanwhile neither takes away what's typed nor turns one form into the other: the
 * server refuses the save, and says why.
 */
function EditTask({
  opened,
  users,
}: {
  opened: Opened;
  users: FunctionReturnType<typeof api.users.list>;
}): JSX.Element {
  const [task] = useState(opened);
  const taskId = task._id;
  const rules = useQuery(api.settings.list);
  const now = useNow();
  const updateTask = useMutation(api.tasks.update);
  const approveProposal = useMutation(api.tasks.approveProposal);
  const router = useRouter();
  const toast = useToast();
  const user = useSignedInUser();
  const c = usePageColors();
  // Whoever has left can't be given work, and isn't in the lists: start without them.
  const [initial] = useState(() => {
    const isHere = (id: Id<"users">) => users.some((one) => one._id === id && one.isActive);
    const values = taskToFormValues(task);
    return {
      ...values,
      ownerIds: values.ownerIds.filter(isHere),
      reviewerIds: values.reviewerIds.filter(isHere),
    };
  });
  const isProposal = task.status === "proposed";
  if (isPlanLocked(task.status)) {
    return (
      <Screen isForm title="Edit task">
        <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: c.muted }}>
          {lockedNote(task.status)}
        </Text>
      </Screen>
    );
  }
  // An admin's task moves only through a request for more time, decided by the admin task
  // reviewer (the server refuses too): nobody approves their own work.
  const ownerIsAdmin = users.some((u) => u._id === task.ownerId && u.role === "admin");
  const deadlineLockedReason =
    isProposal || (!ownerIsAdmin && task.ownerId !== user._id)
      ? undefined
      : task.ownerId === user._id
        ? "This task is yours, so ask for more time to move its deadline. Someone else decides."
        : "This is an admin's task, so they ask for more time to move its deadline. Whoever checks admins' work decides.";
  // Work has begun (convex/tasks.ts → hasStarted): a later deadline is judged by the late rule.
  const started =
    task.status !== "todo" ||
    task.progress > 0 ||
    (task.deadline !== undefined && task.deadline <= now);
  const windowValue = ruleValue(rules, "extensionLateWindowHours");
  const deadlineMove =
    !isProposal && started && task.deadline !== undefined
      ? {
          current: task.deadline,
          windowHours: typeof windowValue === "number" ? windowValue : 24,
          alreadyLate: task.countsAsLate,
        }
      : undefined;

  return (
    <OnlyIf area="work" level={isProposal ? "do" : "edit"}>
      <TaskForm
        mode={isProposal ? "approve" : "edit"}
        initial={initial}
        lockFeature
        deadlineLockedReason={deadlineLockedReason}
        deadlineMove={deadlineMove}
        onSubmit={async (values, deadlineChangeType) => {
          const plan = toTaskPlan(values);
          if (isProposal) await approveProposal({ taskId, ...plan, alsoFor: toAlsoFor(values) });
          else await updateTask({ taskId, ...plan, deadlineChangeType });
          toast(isProposal ? "Idea approved. It's on the Board" : "Task saved");
          // Opened straight from a link or a web refresh, there may be nothing to go back to.
          if (router.canGoBack()) router.back();
          else router.replace({ pathname: "/tasks/[taskId]", params: { taskId } });
        }}
      />
    </OnlyIf>
  );
}
