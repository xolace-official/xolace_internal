import { useQuery } from "convex/react";
import type { JSX } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { REACTIONS, type Reaction } from "@convex/lib/validators";

import { firstName } from "@/components/board/task-lines";
import { listNames } from "@/components/feedback/someone";
import { ListRow, RowIcon } from "@/components/ui/list-row";
import { Sheet, useSheet } from "@/components/ui/sheet";
import { SheetHeader } from "@/components/ui/sheet-header";
import { symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { REACTION_LABELS } from "@/constants/labels";
import { tick } from "@/lib/haptics";

import { useNames } from "./chats";

export type MessageChoice =
  | { do: "react"; as: Reaction }
  | { do: "reply" }
  | { do: "point" }
  | { do: "task" }
  | { do: "delete" };

type Props = {
  messageId: Id<"chatMessages">;
  /** You wrote it: who has read it shows. */
  isMine: boolean;
  /** You wrote it less than an hour ago, so you can take it back. */
  canDelete: boolean;
  /** What it says, or "Photo". */
  words: string;
  mine: Reaction | undefined;
  /** Its words can become a task or a point; a photo alone can't. */
  hasText: boolean;
  /** Called as the card starts to close: open the next one from `onClose`. */
  onChoose: (choice: MessageChoice) => void;
};

/** What you can do with a message: react, answer it, or turn it into work. */
export function MessageSheet({ onClose, ...props }: Props & { onClose: () => void }): JSX.Element {
  return (
    <Sheet onClose={onClose}>
      <Body {...props} />
    </Sheet>
  );
}

/** "Seen by Ama and Kofi", "Seen by everyone", "Nobody has seen it yet". */
function useSeenLine(messageId: Id<"chatMessages">, isMine: boolean): string | null {
  const read = useQuery(api.chats.seenBy, isMine ? { messageId } : "skip");
  const nameOf = useNames();
  if (!isMine) return null;
  if (read === undefined) return "…";
  if (read === null || (read.seen.length === 0 && read.waiting.length === 0)) return null;
  if (read.seen.length === 0) return "Nobody has seen it yet";
  if (read.waiting.length === 0) return "Seen by everyone";
  const names = read.seen.map((id) => firstName(nameOf(id)));
  return names.length <= 4
    ? `Seen by ${listNames(names)}`
    : `Seen by ${names.length} of ${names.length + read.waiting.length} people`;
}

function Body({
  messageId,
  isMine,
  canDelete,
  words,
  mine,
  hasText,
  onChoose,
}: Props): JSX.Element {
  const seen = useSeenLine(messageId, isMine);
  const c = usePageColors();
  const insets = useSafeAreaInsets();
  const { close } = useSheet();
  const choose = (choice: MessageChoice) => {
    onChoose(choice);
    close();
  };
  const rows = [
    { choice: { do: "reply" }, symbol: symbols.reply, label: "Reply", detail: undefined },
    ...(hasText
      ? ([
          {
            choice: { do: "task" },
            symbol: symbols.tabTasks,
            label: "Make it a task",
            detail: "Starts a new task with these words",
          },
          {
            choice: { do: "point" },
            symbol: symbols.tabTalks,
            label: "Bring up next time",
            detail: "Goes in Meeting notes, for the whole team to see",
          },
        ] as const)
      : []),
    ...(canDelete
      ? ([
          {
            choice: { do: "delete" },
            symbol: symbols.trash,
            label: "Delete",
            detail: "For everyone in the chat",
          },
        ] as const)
      : []),
  ] as const;
  return (
    <View style={{ paddingBottom: insets.bottom + 12 }}>
      <SheetHeader title="Message" note={words.length > 120 ? `${words.slice(0, 119)}…` : words} />
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 12 }}>
        {seen === null ? null : (
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{seen}</Text>
        )}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {REACTIONS.map((as) => (
            <Pressable
              key={as}
              accessibilityRole="button"
              accessibilityLabel={REACTION_LABELS[as].label}
              accessibilityState={{ selected: as === mine }}
              onPress={() => {
                tick();
                choose({ do: "react", as });
              }}
              style={({ pressed }) => ({
                flex: 1,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.panelHigh,
                borderWidth: 2,
                borderColor: as === mine ? c.text : c.panelHigh,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text allowFontScaling={false} style={{ fontSize: 20 }}>
                {REACTION_LABELS[as].emoji}
              </Text>
            </Pressable>
          ))}
        </View>
        <View>
          {rows.map(({ choice, symbol, label, detail }, i) => (
            <ListRow
              key={label}
              leading={<RowIcon symbol={symbol} isDanger={choice.do === "delete"} />}
              leadingWidth={28}
              accessibilityLabel={[label, detail].filter(Boolean).join(", ")}
              isFirst={i === 0}
              minHeight={60}
              onPress={() => choose(choice)}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    fontFamily: fonts.medium,
                    fontSize: 17,
                    color: choice.do === "delete" ? c.danger : c.text,
                  }}
                >
                  {label}
                </Text>
                {detail === undefined ? null : (
                  <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>
                    {detail}
                  </Text>
                )}
              </View>
            </ListRow>
          ))}
        </View>
      </View>
    </View>
  );
}
