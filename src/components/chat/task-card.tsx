import { useQuery } from "convex/react";
import { useRouter } from "expo-router";
import type { JSX } from "react";
import { Pressable, Text } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { TASK_STATUS_LABELS } from "@/constants/labels";
import { fonts } from "@/components/ui/theme";

/** A task shown in a chat, as it is now rather than as it was when it was sent. */
export function TaskCard({
  taskId,
  ink,
  muted,
  nameOf,
  onHold,
}: {
  taskId: string;
  ink: string;
  muted: string;
  nameOf: (id: Id<"users">) => string;
  onHold: () => void;
}): JSX.Element {
  const router = useRouter();
  const task = useQuery(api.chats.task, { taskId });
  const detail =
    task === undefined
      ? "Loading"
      : task === null
        ? "It isn't there any more"
        : [
            TASK_STATUS_LABELS[task.status],
            task.ownerId === null ? null : nameOf(task.ownerId),
            task.progress > 0 && task.progress < 100 ? `${task.progress}%` : null,
          ]
            .filter(Boolean)
            .join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Task: ${task?.title ?? ""}, ${detail}`}
      accessibilityHint="Opens the task"
      disabled={task == null}
      onPress={() => {
        if (task != null) {
          router.push({ pathname: "/tasks/[taskId]", params: { taskId: task.id } });
        }
      }}
      onLongPress={onHold}
      style={({ pressed }) => ({
        width: 230,
        minHeight: 60,
        justifyContent: "center",
        gap: 2,
        marginVertical: 2,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: muted,
        paddingHorizontal: 12,
        paddingVertical: 10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text
        numberOfLines={2}
        style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: ink }}
      >
        {task?.title ?? "Task"}
      </Text>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: muted }}>{detail}</Text>
    </Pressable>
  );
}
