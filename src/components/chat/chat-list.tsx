import { useRouter } from "expo-router";
import { useEffect, useState, type JSX } from "react";
import { Pressable, Text, View } from "react-native";

import { firstName } from "@/components/board/task-lines";
import { ListRow } from "@/components/ui/list-row";
import { Section } from "@/components/ui/section";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useNoCapture } from "@/lib/no-capture";
import { useSignedInUser } from "@/lib/use-current-user";
import { useNow } from "@/lib/use-now";

import { ChatPicture } from "./chat-picture";
import {
  eventLine,
  typingLine,
  useChats,
  useChatStatus,
  useNames,
  useSearchMessages,
  type Chat,
  type ChatMessage,
} from "./chats";
import { shortWhen } from "./clock";
import { SearchBox } from "./search-box";
import { Ticks } from "./ticks";
import type { Receipt } from "./feed";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const NOTHING: Record<Filter, string> = {
  all: "No chat with that name.",
  unread: "You've read everything.",
};

/** Your chats, as in WhatsApp: the team's at the top, then the last one written in. The search finds
 * chats by name, and what was written in them. */
export function ChatList(): JSX.Element {
  const c = usePageColors();
  const router = useRouter();
  const nameOf = useNames();
  const now = useNow();
  const chats = useChats();
  const status = useChatStatus();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const words = search.trim().toLowerCase();
  const found = useFound(words, chats);
  useNoCapture();
  if (chats === undefined) return <ListSkeleton rows={4} />;
  const shown = chats
    .filter((chat) => chat.name.toLowerCase().includes(words))
    .filter((chat) => words !== "" || filter === "all" || chat.unread > 0);
  const open = (chat: Chat, at?: string) =>
    router.push({ pathname: "/chats/[chatId]", params: { chatId: chat.id, at } });
  const quiet = { fontFamily: fonts.medium, fontSize: 15, color: c.muted } as const;
  return (
    <View style={{ gap: 10 }}>
      <SearchBox label="Search your chats" value={search} onChange={setSearch} />
      {words === "" ? (
        <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 8 }}>
          {FILTERS.map(({ key, label }) => {
            const isOn = key === filter;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isOn }}
                hitSlop={{ top: 5, bottom: 5 }}
                onPress={() => setFilter(key)}
                style={({ pressed }) => ({
                  minHeight: 34,
                  justifyContent: "center",
                  borderRadius: 17,
                  paddingHorizontal: 14,
                  backgroundColor: isOn ? c.text : c.panel,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: fonts.semibold,
                    fontSize: 14,
                    color: isOn ? c.page : c.text,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {status === "failed" || status === "off" ? (
        <Text accessibilityLiveRegion="polite" style={quiet}>
          {status === "off"
            ? "Chats aren't ready here yet."
            : "Can't reach your chats. Trying again…"}
        </Text>
      ) : null}
      <View>
        {shown.map((chat, i) => (
          <ChatRow
            key={chat.id}
            chat={chat}
            isFirst={i === 0}
            now={now}
            nameOf={nameOf}
            onPress={() => open(chat)}
          />
        ))}
        {shown.length === 0 && words.length < 2 ? (
          <Text style={{ ...quiet, paddingVertical: 18 }}>
            {words === "" ? NOTHING[filter] : NOTHING.all}
          </Text>
        ) : null}
      </View>
      {words.length < 2 ? null : (
        <Section title="Messages">
          {found === null ? (
            <ListSkeleton rows={2} />
          ) : (
            <View>
              {found.map(({ chat, message }, i) => (
                <ListRow
                  key={message.id}
                  leading={null}
                  leadingWidth={0}
                  isFirst={i === 0}
                  minHeight={64}
                  accessibilityLabel={`${chat.name}, ${nameOf(message.from)}: ${message.words}, ${shortWhen(message.at, now)}`}
                  onPress={() => open(chat, message.id)}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
                      <Text
                        numberOfLines={1}
                        style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16, color: c.text }}
                      >
                        {chat.name}
                      </Text>
                      <Text style={{ ...quiet, fontSize: 14 }}>{shortWhen(message.at, now)}</Text>
                    </View>
                    <Text numberOfLines={2} style={quiet}>
                      {chat.withId === null || nameOf(message.from) === "You"
                        ? `${firstName(nameOf(message.from))}: ${message.words}`
                        : message.words}
                    </Text>
                  </View>
                </ListRow>
              ))}
              {found.length === 0 ? (
                <Text style={{ ...quiet, paddingVertical: 18 }}>Nothing with those words.</Text>
              ) : null}
            </View>
          )}
        </Section>
      )}
    </View>
  );
}

type Found = { chat: Chat; message: ChatMessage };

/** Messages with these words, a moment after you stop typing; null while looking. */
function useFound(words: string, chats: readonly Chat[] | undefined): Found[] | null {
  const searchMessages = useSearchMessages();
  const [answer, setAnswer] = useState<{
    words: string;
    found: { streamId: string; message: ChatMessage }[];
  } | null>(null);
  useEffect(() => {
    if (words.length < 2) return;
    let isOld = false;
    const timer = setTimeout(() => {
      searchMessages(words)
        .catch(() => [])
        .then((found) => {
          if (!isOld) setAnswer({ words, found });
        });
    }, 350);
    return () => {
      isOld = true;
      clearTimeout(timer);
    };
  }, [words, searchMessages]);
  if (answer?.words !== words) return null;
  return answer.found.flatMap(({ streamId, message }) => {
    const chat = chats?.find((one) => one.streamId === streamId);
    // Not from before you were added, nor what was taken back.
    if (chat === undefined || message.at < chat.since || message.isDeleted) return [];
    return [{ chat, message }];
  });
}

/** Under a chat's name: who is typing, or the last thing in it. */
function lineOf(chat: Chat, nameOf: ReturnType<typeof useNames>): string {
  const { last, typing, withId } = chat;
  const isGroup = withId === null;
  if (typing.length > 0) return typingLine(typing, nameOf, isGroup);
  if (!chat.isLoaded) return "…";
  if (last === null) return chat.isTeam ? "Everyone on the team is in this chat" : "Say hello";
  if (last.event !== null) return eventLine(last, nameOf);
  const from = nameOf(last.from);
  // Yours has ticks before it, so it needs no "You".
  return isGroup && from !== "You" ? `${firstName(from)}: ${last.words}` : last.words;
}

function ChatRow({
  chat,
  isFirst,
  now,
  nameOf,
  onPress,
}: {
  chat: Chat;
  isFirst: boolean;
  now: number;
  nameOf: ReturnType<typeof useNames>;
  onPress: () => void;
}): JSX.Element {
  const c = usePageColors();
  const me = useSignedInUser()._id;
  const { last, typing } = chat;
  const words = lineOf(chat, nameOf);
  const when = last === null ? "" : shortWhen(last.at, now);
  const isNew = chat.unread > 0;
  const receipt: Receipt | null =
    typing.length > 0 || last?.from !== me || last.event !== null || last.isDeleted
      ? null
      : chat.receipt;
  return (
    <ListRow
      leading={<ChatPicture chat={chat} size={52} />}
      leadingWidth={52}
      isFirst={isFirst}
      minHeight={78}
      accessibilityLabel={[
        chat.name,
        isNew ? `${chat.unread} new` : "",
        words,
        when,
        chat.isMuted ? "muted" : "",
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12 }}>
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontFamily: fonts.bold, fontSize: 17, color: c.text }}
          >
            {chat.name}
          </Text>
          <Text
            style={{
              fontFamily: isNew ? fonts.semibold : fonts.medium,
              fontSize: 14,
              color: isNew ? c.primaryText : c.muted,
            }}
          >
            {when}
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {receipt === null ? null : <Ticks receipt={receipt} color={c.muted} />}
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: isNew ? fonts.semibold : fonts.medium,
              fontSize: 15,
              color: typing.length > 0 ? c.primaryText : isNew ? c.text : c.muted,
            }}
          >
            {words}
          </Text>
          {chat.isMuted ? <Sym symbol={symbols.bellOff} size={16} color={c.muted} /> : null}
          {isNew ? (
            <View
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                paddingHorizontal: 6,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: c.text,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.2}
                style={{ fontFamily: fonts.bold, fontSize: 13, color: c.page }}
              >
                {chat.unread > 99 ? "99+" : chat.unread}
              </Text>
            </View>
          ) : chat.isTeam ? (
            <Sym symbol={symbols.pin} size={15} color={c.muted} />
          ) : null}
        </View>
      </View>
    </ListRow>
  );
}
