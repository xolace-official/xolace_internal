import type { JSX } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import type { Id } from "@convex/_generated/dataModel";

import { plural } from "@/components/board/board-stats";
import { Avatar } from "@/components/people/avatar";
import { Sym, symbols } from "@/components/ui/sym";
import { colors, fonts, useChatColors, usePageColors } from "@/components/ui/theme";
import { REACTION_LABELS } from "@/constants/labels";

import { clock, length, size } from "./clock";
import type { ChatFile, ChatMessage, Receipt } from "./feed";
import { splitLinks } from "./links";
import { PollCard } from "./poll-card";
import { TaskCard } from "./task-card";
import { RECEIPT_WORDS, Ticks } from "./ticks";
import { VoiceNote } from "./voice-note";
import { CADENCE, splitBold } from "./welcome";

const LOGO = require("../../../assets/images/icon.png") as number;
const RADIUS = 16;
const TAIL = 9;
export const AVATAR = 30;
const PHOTO = 250;

/** What you can do with a message where it is; holding it opens the rest (message-menu.tsx). */
export type BubbleActions = {
  onHold: () => void;
  onOpenPhoto: (uri: string) => void;
  onOpenFile: (file: ChatFile) => void;
  onOpenQuote: (messageId: string) => void;
  onOpenThread: () => void;
  onVote: (optionId: string) => void;
};

/** A line from Cadence or a day, in the middle: "You made this group", "Today". */
export function ChatLine({ children }: { children: string }): JSX.Element {
  const { theirs } = useChatColors();
  return (
    <Text
      maxFontSizeMultiplier={1.5}
      style={{
        alignSelf: "center",
        overflow: "hidden",
        maxWidth: 300,
        marginVertical: 8,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 5,
        textAlign: "center",
        backgroundColor: theirs.fill,
        fontFamily: fonts.semibold,
        fontSize: 12.5,
        lineHeight: 18,
        color: theirs.muted,
      }}
    >
      {children}
    </Text>
  );
}

/** "3 new messages", across the chat, over the first you hadn't read. */
export function NewLine({ count }: { count: number }): JSX.Element {
  const { mine } = useChatColors();
  return (
    <View
      style={{
        marginHorizontal: -10,
        marginVertical: 8,
        alignItems: "center",
        backgroundColor: mine.fill,
        paddingVertical: 5,
      }}
    >
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: mine.ink }}>
        {plural(count, "new message")}
      </Text>
    </View>
  );
}

/** Somebody's colour in a group: always the same one. */
function nameColor(id: string, all: readonly string[]): string {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return all[sum % all.length];
}

/** A photo as it is, but never a sliver: neither very wide nor very tall. */
function photoSize({ width, height }: { width: number; height: number }) {
  const ratio = Math.min(1.8, Math.max(0.72, width / Math.max(1, height)));
  return { width: PHOTO, height: Math.round(PHOTO / ratio) };
}

/** What a screen reader says of it. */
function spoken(message: ChatMessage, name: string, receipt: Receipt | null): string {
  const { voice, file, photo, text } = message;
  const what = message.isDeleted
    ? "Deleted message"
    : voice !== null
      ? `Voice note, ${length(voice.seconds)}`
      : file !== null
        ? `File, ${file.name}`
        : photo !== null && text !== ""
          ? `Photo. ${text}`
          : message.words;
  return [
    `${name}: ${what}`,
    clock(message.at),
    message.isEdited ? "edited" : null,
    message.isPinned ? "pinned" : null,
    receipt === null ? null : RECEIPT_WORDS[receipt],
    message.reactions.length === 0
      ? null
      : message.reactions.map(({ as }) => REACTION_LABELS[as].label).join(", "),
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * One message, as in WhatsApp: yours on the right, everyone else's on the left, the first of several
 * in a row with a tail. In a group theirs have a name, and a picture beside them.
 */
export function Bubble({
  message,
  isMine,
  isFirst,
  isGroup,
  receipt,
  nameOf,
  actions,
  isPreview = false,
  hidesReplies = false,
}: {
  message: ChatMessage;
  isMine: boolean;
  /** The first of several from the same person. */
  isFirst: boolean;
  isGroup: boolean;
  /** How far one of yours has got; null for everyone else's. */
  receipt: Receipt | null;
  nameOf: (id: Id<"users">) => string;
  actions: BubbleActions;
  /** The copy lifted over the page while its menu is open: only to look at. */
  isPreview?: boolean;
  hidesReplies?: boolean;
}): JSX.Element {
  const chat = useChatColors();
  const c = usePageColors();
  const { fill, ink, muted } = isMine ? chat.mine : chat.theirs;
  const { onHold } = actions;
  const { photo, voice, file, taskId, poll, answers, text, isDeleted } = message;
  const name = nameOf(message.from);
  const at = clock(message.at);
  const links = splitLinks(text);
  const link = links.find(({ url }) => url !== undefined)?.url;
  const openLink = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const inside = [
    ...(photo === null
      ? []
      : [{ name: "photo", label: "Open the photo", run: () => actions.onOpenPhoto(photo.uri) }]),
    ...(file === null || file.url === ""
      ? []
      : [{ name: "file", label: "Open the file", run: () => actions.onOpenFile(file) }]),
    ...(link === undefined
      ? []
      : [{ name: "link", label: "Open the link", run: () => openLink(link) }]),
    ...(answers === null
      ? []
      : [
          {
            name: "quote",
            label: "Go to the message it answers",
            run: () => actions.onOpenQuote(answers.id),
          },
        ]),
  ];
  const hasWords = isDeleted || text !== "";
  const isWelcome = message.from === CADENCE;
  const hasMenu = !isDeleted && !isWelcome;
  // The time sits in the last line of the words, or over the corner of a photo on its own.
  const isBare = photo !== null && !hasWords;
  const meta = (color: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
      {message.isPinned ? <Sym symbol={symbols.pin} size={11} color={color} /> : null}
      <Text allowFontScaling={false} style={{ fontFamily: fonts.medium, fontSize: 11.5, color }}>
        {message.isEdited ? `Edited ${at}` : at}
      </Text>
      {receipt === null ? null : <Ticks receipt={receipt} color={color} />}
    </View>
  );
  // Room for the time at the end of the last line, so the words flow around it.
  const room =
    "\u00A0".repeat(4 + (message.isEdited ? 11 : 0) + (message.isPinned ? 4 : 0)) +
    "\u00A0".repeat(receipt === null ? 8 : 14);

  return (
    <View
      style={{
        maxWidth: "86%",
        alignSelf: isMine ? "flex-end" : "flex-start",
        flexDirection: "row",
        gap: 6,
        marginTop: isFirst ? 8 : 2,
      }}
    >
      {isMine || !isGroup ? null : (
        <View style={{ width: AVATAR }}>
          {!isFirst ? null : isWelcome ? (
            <Image
              accessible={false}
              source={LOGO}
              // Android: shrink it as it loads, not after.
              resizeMethod="resize"
              style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2 }}
            />
          ) : (
            <Avatar size={AVATAR} name={name} />
          )}
        </View>
      )}
      <View
        style={{
          flexShrink: 1,
          alignItems: isMine ? "flex-end" : "flex-start",
          paddingLeft: isMine ? 0 : TAIL,
          paddingRight: isMine ? TAIL : 0,
        }}
      >
        {isFirst ? (
          <Svg
            width={TAIL + 1}
            height={12}
            viewBox="0 0 10 12"
            style={{ position: "absolute", top: 0, ...(isMine ? { right: 0 } : { left: 0 }) }}
          >
            <Path
              d={isMine ? "M0 0H7.6Q10 0 8.4 2L0 12Z" : "M10 0H2.4Q0 0 1.6 2L10 12Z"}
              fill={fill}
            />
          </Svg>
        ) : null}
        <Pressable
          // A screen reader reads the bubble as one thing, so what's inside opens from its actions,
          // except where there are buttons of its own to reach.
          accessible={voice === null && poll === null && taskId === null && file === null}
          accessibilityLabel={spoken(message, name, receipt)}
          accessibilityHint={hasMenu ? "Hold for more" : undefined}
          accessibilityActions={[
            ...inside.map(({ name: key, label }) => ({ name: key, label })),
            ...(hasMenu ? [{ name: "longpress", label: "More" }] : []),
          ]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === "longpress") onHold();
            else inside.find(({ name: key }) => key === nativeEvent.actionName)?.run();
          }}
          disabled={isPreview || !hasMenu}
          delayLongPress={280}
          onLongPress={onHold}
          // One that didn't go says what can be done about it at a tap.
          onPress={message.state === "failed" ? onHold : undefined}
          style={{
            overflow: "hidden",
            borderRadius: RADIUS,
            borderTopLeftRadius: isFirst && !isMine ? 0 : RADIUS,
            borderTopRightRadius: isFirst && isMine ? 0 : RADIUS,
            backgroundColor: fill,
            padding: photo === null ? 0 : 4,
          }}
        >
          <View style={{ paddingHorizontal: photo === null ? 11 : 0 }}>
            {isGroup && !isMine && isFirst ? (
              <Text
                numberOfLines={1}
                style={{
                  paddingTop: 7,
                  paddingHorizontal: photo === null ? 0 : 7,
                  paddingBottom: photo === null ? 0 : 5,
                  fontFamily: fonts.bold,
                  fontSize: 13,
                  color: nameColor(message.from, chat.names),
                }}
              >
                {name}
              </Text>
            ) : null}
            {answers === null ? null : (
              <Pressable
                accessible={false}
                disabled={isPreview}
                onPress={() => actions.onOpenQuote(answers.id)}
                onLongPress={onHold}
                style={{
                  overflow: "hidden",
                  marginTop: 7,
                  marginHorizontal: photo === null ? -4 : 3,
                  marginBottom: photo === null ? 0 : 5,
                  borderRadius: 9,
                  paddingHorizontal: 9,
                  paddingVertical: 6,
                }}
              >
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    right: 0,
                    bottom: 0,
                    left: 0,
                    backgroundColor: ink,
                    opacity: 0.07,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: fonts.bold,
                    fontSize: 13,
                    color: isMine ? ink : nameColor(answers.from, chat.names),
                  }}
                >
                  {nameOf(answers.from)}
                </Text>
                <Text
                  numberOfLines={2}
                  style={{ fontFamily: fonts.medium, fontSize: 13.5, color: muted }}
                >
                  {answers.words}
                </Text>
              </Pressable>
            )}
            {photo === null ? null : (
              <Pressable
                accessible={false}
                disabled={isPreview}
                onPress={() => actions.onOpenPhoto(photo.uri)}
                onLongPress={onHold}
              >
                <Image
                  accessible={false}
                  source={{ uri: photo.uri }}
                  resizeMode="cover"
                  style={{ ...photoSize(photo), maxWidth: "100%", borderRadius: RADIUS - 4 }}
                />
                {isBare ? (
                  <View
                    style={{
                      position: "absolute",
                      right: 6,
                      bottom: 6,
                      borderRadius: 9,
                      paddingHorizontal: 7,
                      paddingVertical: 3,
                      backgroundColor: colors.closeFill,
                    }}
                  >
                    {meta(colors.white)}
                  </View>
                ) : null}
              </Pressable>
            )}
            {voice === null ? null : (
              <View style={{ paddingTop: 4, paddingBottom: 6, marginLeft: -6 }}>
                <VoiceNote
                  message={message}
                  ink={ink}
                  muted={muted}
                  end={meta(muted)}
                  onHold={onHold}
                />
              </View>
            )}
            {file === null ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`File, ${file.name}`}
                accessibilityHint="Opens it"
                // Still on its way up: there's nothing to open yet.
                disabled={isPreview || file.url === ""}
                onPress={() => actions.onOpenFile(file)}
                onLongPress={onHold}
                style={({ pressed }) => ({
                  minHeight: 52,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingTop: 8,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Sym symbol={symbols.file} size={28} color={ink} />
                <View style={{ flexShrink: 1, minWidth: 140 }}>
                  <Text
                    numberOfLines={2}
                    style={{ fontFamily: fonts.semibold, fontSize: 15, color: ink }}
                  >
                    {file.name}
                  </Text>
                  {file.bytes === null ? null : (
                    <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: muted }}>
                      {size(file.bytes)}
                    </Text>
                  )}
                </View>
              </Pressable>
            )}
            {taskId === null ? null : (
              <View style={{ paddingTop: 7, marginHorizontal: -3 }}>
                <TaskCard taskId={taskId} ink={ink} muted={muted} nameOf={nameOf} onHold={onHold} />
              </View>
            )}
            {poll === null ? null : (
              <View style={{ paddingTop: 7 }}>
                <PollCard
                  poll={poll}
                  ink={ink}
                  muted={muted}
                  nameOf={nameOf}
                  onVote={actions.onVote}
                  onHold={onHold}
                />
              </View>
            )}
            {hasWords ? (
              <View style={{ paddingHorizontal: photo === null ? 0 : 7 }}>
                <Text
                  style={{
                    paddingTop: 6,
                    paddingBottom: 7,
                    fontFamily: fonts.medium,
                    fontSize: 16,
                    lineHeight: 21,
                    color: isDeleted ? muted : ink,
                  }}
                >
                  {isDeleted
                    ? isMine
                      ? "You deleted this message"
                      : "This message was deleted"
                    : isWelcome
                      ? splitBold(text).map(({ text: part, isBold }, i) => (
                          <Text key={i} style={isBold ? { fontFamily: fonts.bold } : undefined}>
                            {part}
                          </Text>
                        ))
                      : links.map(({ text: part, url }, i) =>
                          url === undefined ? (
                            part
                          ) : (
                            <Text
                              key={i}
                              accessibilityRole="link"
                              onPress={() => openLink(url)}
                              onLongPress={onHold}
                              style={{ textDecorationLine: "underline" }}
                            >
                              {part}
                            </Text>
                          )
                        )}
                  <Text allowFontScaling={false} style={{ fontSize: 11.5 }}>
                    {room}
                  </Text>
                </Text>
                <View style={{ position: "absolute", right: 0, bottom: 5 }}>{meta(muted)}</View>
              </View>
            ) : isBare || voice !== null ? null : (
              <View style={{ alignSelf: "flex-end", paddingTop: 2, paddingBottom: 6 }}>
                {meta(muted)}
              </View>
            )}
          </View>
        </Pressable>
        {message.reactions.length === 0 ? null : (
          <Pressable
            accessible={false}
            disabled={isPreview}
            hitSlop={8}
            onPress={onHold}
            style={{
              marginTop: -8,
              marginHorizontal: 8,
              borderRadius: 13,
              borderWidth: 2,
              borderColor: chat.wall,
              backgroundColor: chat.theirs.fill,
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <Text
              allowFontScaling={false}
              style={{ fontFamily: fonts.semibold, fontSize: 13, color: chat.theirs.ink }}
            >
              {[...new Set(message.reactions.map(({ as }) => as))]
                .map((as) => REACTION_LABELS[as].emoji)
                .join("")}
              {message.reactions.length > 1 ? ` ${message.reactions.length}` : ""}
            </Text>
          </Pressable>
        )}
        {message.replies === 0 || hidesReplies ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${plural(message.replies, "reply", "replies")} in its thread`}
            disabled={isPreview}
            hitSlop={{ top: 4, bottom: 6 }}
            onPress={actions.onOpenThread}
            style={({ pressed }) => ({
              minHeight: 32,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginTop: 3,
              borderRadius: 16,
              paddingHorizontal: 12,
              backgroundColor: chat.theirs.fill,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Sym symbol={symbols.thread} size={15} color={c.primaryText} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: c.primaryText }}>
              {plural(message.replies, "reply", "replies")}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
