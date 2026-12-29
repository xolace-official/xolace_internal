import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { TASK_STATUS_LABELS } from "@/constants/labels";

import type { LogView } from "./log-days";

/** A log's words: what they did, what's next, what's in the way, then the tasks it was about. */
export function LogBody({
  log,
  isYou,
  onOpenTask,
}: {
  log: LogView;
  isYou: boolean;
  /** Left out, the tasks are only named. */
  onOpenTask?: (taskId: string) => void;
}): JSX.Element {
  const c = usePageColors();
  const part = (label: string | null, words: string | undefined, isLate = false) =>
    words === undefined || words === "" ? null : (
      <View style={{ gap: 3 }}>
        {label !== null ? (
          <Text
            style={{
              fontFamily: fonts.semibold,
              fontSize: 14,
              color: isLate ? c.danger : c.muted,
            }}
          >
            {label}
          </Text>
        ) : null}
        <Text
          selectable
          style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 24, color: c.text }}
        >
          {words}
        </Text>
      </View>
    );
  return (
    <View style={{ gap: 18 }}>
      {part(log.isWeekend ? null : isYou ? "What you did" : "What they did", log.done)}
      {part("What's next", log.next)}
      {part("In the way", log.blockers, true)}
      {log.tasks.length > 0 ? (
        <View>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: c.muted }}>
            {log.tasks.length === 1 ? "Task" : "Tasks"}
          </Text>
          {log.tasks.map((task, i) => (
            <Pressable
              key={task._id}
              accessibilityRole="button"
              accessibilityLabel={`${task.title}, ${TASK_STATUS_LABELS[task.status]}`}
              accessibilityHint={onOpenTask === undefined ? undefined : "Opens the task"}
              disabled={onOpenTask === undefined}
              onPress={() => onOpenTask?.(task._id)}
              style={({ pressed }) => ({
                minHeight: 50,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: c.hairline,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text
                numberOfLines={1}
                style={{ flex: 1, fontFamily: fonts.medium, fontSize: 16, color: c.text }}
              >
                {task.title}
              </Text>
              {onOpenTask === undefined ? null : (
                <Sym symbol={symbols.forward} size={14} color={c.muted} weight="semibold" />
              )}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
