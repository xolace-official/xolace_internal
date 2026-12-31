import { useRouter } from "expo-router";
import { useState, type JSX } from "react";
import { Text, TextInput, View } from "react-native";

import { timeShort } from "@/components/activity/describe";
import { firstName } from "@/components/board/task-lines";
import { ListRow } from "@/components/ui/list-row";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Sym, symbols } from "@/components/ui/sym";
import { fonts, usePageColors } from "@/components/ui/theme";
import { useNow } from "@/lib/use-now";

import { ChatPicture } from "./chat-picture";
import { eventLine, useChats, useNames, type Chat } from "./chats";

/** Your chats, as in WhatsApp: the team's at the top, then the last one written in, and a search. */
export function ChatList(): JSX.Element {
  const c = usePageColors();
  const router = useRouter();
  const nameOf = useNames();
  const now = useNow();
  const chats = useChats();
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  if (chats === undefined) return <ListSkeleton rows={4} />;
  const shown = chats.filter((chat) => chat.name.toLowerCase().includes(words));
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          height: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderRadius: 22,
          paddingHorizontal: 16,
          backgroundColor: c.panel,
        }}
      >
        <Sym symbol={symbols.search} size={18} color={c.muted} />
        <TextInput
          accessibilityLabel="Search your chats"
          value={search}
          onChangeText={setSearch}
          placeholder="Search"
          placeholderTextColor={c.muted}
          selectionColor={c.text}
          cursorColor={c.text}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={{
            flex: 1,
            height: 44,
            paddingVertical: 0,
            fontFamily: fonts.medium,
            fontSize: 16,
            color: c.text,
          }}
        />
      </View>
      <View>
        {shown.map((chat, i) => (
          <ChatRow
            key={chat.id}
            chat={chat}
            isFirst={i === 0}
            now={now}
            nameOf={nameOf}
            onPress={() =>
              router.push({ pathname: "/chats/[chatId]", params: { chatId: chat.id } })
            }
          />
        ))}
        {shown.length === 0 ? (
          <Text
            style={{
              paddingVertical: 18,
              fontFamily: fonts.medium,
              fontSize: 15,
              color: c.muted,
            }}
          >
            No chat with that name.
          </Text>
        ) : null}
      </View>
    </View>
  );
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
  const { last } = chat;
  const words =
    last === null
      ? "Everyone on the team is in this chat"
      : last.event === null
        ? `${firstName(nameOf(last.from))}: ${last.words}`
        : eventLine(last, nameOf);
  const when = last === null ? "" : timeShort(last.at, now);
  const isNew = chat.unread > 0;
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
          <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: c.muted }}>{when}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              fontFamily: isNew ? fonts.semibold : fonts.medium,
              fontSize: 15,
              color: isNew ? c.text : c.muted,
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
                {chat.unread}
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
