import type { JSX } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";

import { Avatar } from "@/components/people/avatar";
import { fonts, usePageColors } from "@/components/ui/theme";
import { REACTION_LABELS, TASK_STATUS_LABELS } from "@/constants/labels";

import type { ChatMessage } from "./chats";
import { splitLinks } from "./links";

const two = (n: number) => String(n).padStart(2, "0");
/** The time on a message, by the phone's own clock: "14:48". */
const clock = (ms: number) => {
  const date = new Date(ms);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
};

/** A line from Cadence or a day, in the middle: "You made this group", "Today". */
export function ChatLine({ children }: { children: string }): JSX.Element {
  const c = usePageColors();
  return (
    <Text
      style={{
        alignSelf: "center",
        maxWidth: 300,
        marginVertical: 8,
        textAlign: "center",
        fontFamily: fonts.medium,
        fontSize: 13,
        lineHeight: 18,
        color: c.muted,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * One message: yours on the right, everyone else's on the left with their name over the first of
 * several in a row and their picture beside the last. Tapping it opens what you can do with it.
 */
export function Bubble({
  message,
  name,
  isMine,
  isFirst,
  isLast,
  answers,
  taskOwner,
  onPress,
  onOpenPhoto,
  onOpenTask,
}: {
  message: ChatMessage;
  /** Who wrote it. */
  name: string;
  isMine: boolean;
  isFirst: boolean;
  isLast: boolean;
  /** The message it answers. */
  answers?: { name: string; words: string };
  /** Whose task it is, when it shows one. */
  taskOwner?: string;
  /** What you can do with it: a tap on the words, or holding any of it. */
  onPress: () => void;
  onOpenPhoto: () => void;
  onOpenTask: () => void;
}): JSX.Element {
  const c = usePageColors();
  const ink = isMine ? c.page : c.text;
  const reactions = message.reactions.map(({ as }) => as);
  const at = clock(message.at);
  const { task, isDeleted } = message;
  // A screen reader reads the bubble as one thing, so what's inside it opens from its actions.
  const link = splitLinks(message.text).find(({ url }) => url !== undefined)?.url;
  const openLink = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const inside = [
    ...(message.photo === null
      ? []
      : [{ name: "photo", label: "Open the photo", open: onOpenPhoto }]),
    ...(task === null ? [] : [{ name: "task", label: "Open the task", open: onOpenTask }]),
    ...(link === undefined
      ? []
      : [{ name: "link", label: "Open the link", open: () => openLink(link) }]),
  ];
  return (
    <View
      style={{
        maxWidth: "84%",
        alignSelf: isMine ? "flex-end" : "flex-start",
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 8,
        marginTop: isFirst ? 10 : 3,
      }}
    >
      {isMine ? null : (
        <View style={{ width: 32 }}>{isLast ? <Avatar size={32} name={name} /> : null}</View>
      )}
      <View style={{ flexShrink: 1, alignItems: isMine ? "flex-end" : "flex-start" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${isMine ? "You" : name}, ${at}. ${message.photo !== null && message.text !== "" ? "Photo. " : ""}${message.words}`}
          accessibilityHint={isDeleted ? undefined : "Reply, react, or make it a task"}
          accessibilityActions={inside.map(({ name, label }) => ({ name, label }))}
          onAccessibilityAction={({ nativeEvent }) =>
            inside.find((one) => one.name === nativeEvent.actionName)?.open()
          }
          disabled={isDeleted}
          onPress={onPress}
          onLongPress={onPress}
          style={({ pressed }) => ({
            overflow: "hidden",
            borderRadius: 20,
            borderBottomLeftRadius: !isMine && isLast ? 6 : 20,
            borderBottomRightRadius: isMine && isLast ? 6 : 20,
            backgroundColor: isMine ? c.text : c.panelHigh,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          {message.photo === null ? null : (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel="Open the photo"
              onPress={onOpenPhoto}
              onLongPress={onPress}
            >
              <Image
                accessible={false}
                source={{ uri: message.photo }}
                resizeMode="cover"
                style={{ width: 230, height: 230 }}
              />
            </Pressable>
          )}
          <View style={{ paddingHorizontal: 14, paddingVertical: 9, gap: 4 }}>
            {!isMine && isFirst ? (
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: ink }}>{name}</Text>
            ) : null}
            {answers === undefined ? null : (
              <View style={{ opacity: 0.75, borderLeftWidth: 2, borderColor: ink, paddingLeft: 8 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: ink }}>
                  {answers.name}
                </Text>
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: fonts.medium, fontSize: 13, color: ink }}
                >
                  {answers.words}
                </Text>
              </View>
            )}
            {task === null ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Task: ${task.title}, ${TASK_STATUS_LABELS[task.status]}`}
                accessibilityHint="Opens the task"
                onPress={onOpenTask}
                onLongPress={onPress}
                style={({ pressed }) => ({
                  minWidth: 210,
                  minHeight: 44,
                  gap: 2,
                  marginVertical: 2,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: ink,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: ink }}
                >
                  {task.title}
                </Text>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: ink, opacity: 0.75 }}>
                  {[TASK_STATUS_LABELS[task.status], taskOwner].filter(Boolean).join(", ")}
                </Text>
              </Pressable>
            )}
            {isDeleted ? (
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: ink, opacity: 0.75 }}>
                {isMine ? "You deleted this message" : "This message was deleted"}
              </Text>
            ) : null}
            {message.text === "" ? null : (
              <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: ink }}>
                {splitLinks(message.text).map(({ text, url }, i) =>
                  url === undefined ? (
                    text
                  ) : (
                    <Text
                      key={i}
                      accessibilityRole="link"
                      onPress={() => openLink(url)}
                      onLongPress={onPress}
                      style={{ textDecorationLine: "underline" }}
                    >
                      {text}
                    </Text>
                  )
                )}
              </Text>
            )}
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                alignSelf: "flex-end",
                fontFamily: fonts.medium,
                fontSize: 12,
                color: ink,
                opacity: 0.75,
              }}
            >
              {at}
            </Text>
          </View>
        </Pressable>
        {reactions.length > 0 ? (
          <View
            accessible
            accessibilityLabel={reactions.map((as) => REACTION_LABELS[as].label).join(", ")}
            style={{
              marginTop: -6,
              marginHorizontal: 10,
              flexDirection: "row",
              gap: 4,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: c.hairline,
              backgroundColor: c.page,
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text }}>
              {[...new Set(reactions)].map((as) => REACTION_LABELS[as].emoji).join(" ")}
              {reactions.length > 1 ? ` ${reactions.length}` : ""}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
