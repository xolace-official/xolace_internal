import { useQuery } from "convex/react";
import { useState, type JSX } from "react";
import { Text, TextInput, View } from "react-native";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

import { ListRow } from "@/components/ui/list-row";
import { Sheet, SheetScrollView, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { ListSkeleton } from "@/components/ui/skeleton";
import { fonts, usePageColors } from "@/components/ui/theme";
import { TASK_STATUS_LABELS } from "@/constants/labels";

/** More than this and typing a few letters is quicker than scrolling. */
const SHOWN = 30;

/** Choosing a task to show in a chat: everyone's, the ones not done first. */
export function TaskSheet({
  onPick,
  onClose,
}: {
  onPick: (taskId: Id<"tasks">) => void;
  onClose: () => void;
}): JSX.Element {
  return (
    <Sheet onClose={onClose}>
      <Body onPick={onPick} />
    </Sheet>
  );
}

function Body({ onPick }: { onPick: (taskId: Id<"tasks">) => void }): JSX.Element {
  const c = usePageColors();
  const { close } = useSheet();
  const board = useQuery(api.tasks.board, {});
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const found = board
    ?.flatMap(({ tasks }) => tasks)
    .filter((task) =>
      [task.title, task.owner?.name ?? ""].some((text) => text.toLowerCase().includes(words))
    )
    .sort((a, b) => Number(a.status === "verified") - Number(b.status === "verified"));
  return (
    <View style={{ flexShrink: 1 }}>
      <SheetHeader title="Show a task" note="It says how the task is doing, and opens it" />
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <TextInput
          accessibilityLabel="Search tasks"
          value={search}
          onChangeText={setSearch}
          placeholder="Search by task or person"
          placeholderTextColor={c.placeholder}
          selectionColor={c.text}
          cursorColor={c.text}
          autoCorrect={false}
          returnKeyType="search"
          style={{
            height: 44,
            borderRadius: 22,
            paddingHorizontal: 16,
            paddingVertical: 0,
            backgroundColor: c.panelHigh,
            fontFamily: fonts.medium,
            fontSize: 16,
            color: c.text,
          }}
        />
      </View>
      <SheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12 }}
      >
        {found === undefined ? <ListSkeleton rows={4} /> : null}
        {found?.length === 0 ? (
          <Text
            style={{ paddingVertical: 18, fontFamily: fonts.medium, fontSize: 15, color: c.muted }}
          >
            {words === "" ? "No tasks yet." : "No task or person with that name."}
          </Text>
        ) : null}
        {found?.slice(0, SHOWN).map((task, i) => {
          const detail = [TASK_STATUS_LABELS[task.status], task.owner?.name]
            .filter(Boolean)
            .join(", ");
          return (
            <ListRow
              key={task._id}
              leading={null}
              leadingWidth={0}
              isFirst={i === 0}
              minHeight={64}
              accessibilityLabel={`${task.title}, ${detail}`}
              onPress={() => {
                onPick(task._id);
                close();
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.semibold, fontSize: 17, color: c.text }}
                >
                  {task.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}
                >
                  {detail}
                </Text>
              </View>
            </ListRow>
          );
        })}
        {found !== undefined && found.length > SHOWN ? (
          <Text style={{ paddingTop: 12, fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
            Search to find the rest.
          </Text>
        ) : null}
      </SheetScrollView>
    </View>
  );
}
