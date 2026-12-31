import { useQuery } from "convex/react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, type JSX } from "react";
import { View } from "react-native";

import { api } from "@convex/_generated/api";

import { plural } from "@/components/board/board-stats";
import { firstName } from "@/components/board/task-lines";
import { ChatBar } from "@/components/chat/chat-bar";
import { ChatPicture } from "@/components/chat/chat-picture";
import {
  typingLine,
  useChat,
  useChatPeople,
  useChatStatus,
  useFeed,
  useNames,
  useViewOrNull,
  useWelcome,
} from "@/components/chat/chats";
import { lastSeen } from "@/components/chat/clock";
import { ChatRoom } from "@/components/chat/room";
import { RoomLoading } from "@/components/chat/room-loading";
import { DetailPage, PageLoading, PageNotFound } from "@/components/ui/detail-page";
import { RoundButton } from "@/components/ui/round-button";
import { symbols } from "@/components/ui/sym";
import { usePageColors } from "@/components/ui/theme";
import { useToast } from "@/components/ui/toast";
import { lookingAt } from "@/lib/push";
import { useNow } from "@/lib/use-now";

/**
 * A chat, as in WhatsApp: the newest message at the bottom, over the box you write in. The one page
 * with a frame of its own rather than `Page`, since it starts at its end and has no big title. Its
 * name opens who is in it. `at` is a message to open at.
 */
export default function ChatScreen(): JSX.Element {
  const { chatId, at } = useLocalSearchParams<{ chatId: string; at?: string }>();
  const chat = useChat(chatId);
  const people = useChatPeople(chat);
  const team = useQuery(api.users.list);
  const feed = useFeed(chat?.streamId);
  const view = useViewOrNull(feed);
  const status = useChatStatus();
  const isOpen = view !== null && !view.isLoading;
  const welcome = useWelcome(isOpen ? chat : null);
  const nameOf = useNames();
  const now = useNow();
  const router = useRouter();
  const toast = useToast();
  const c = usePageColors();

  // What a push would say is on the screen already.
  useFocusEffect(useCallback(() => lookingAt(`/chats/${chatId}`), [chatId]));

  if (chat === undefined) {
    return (
      <DetailPage title="">
        <PageLoading />
      </DetailPage>
    );
  }
  if (chat === null) {
    return (
      <DetailPage title="">
        <PageNotFound message="This chat isn't there any more." />
      </DetailPage>
    );
  }

  const { withId } = chat;
  const typing = view?.typing ?? [];
  const other = withId === null ? undefined : team?.find((user) => user._id === withId);
  const hasLeft = withId !== null && team !== undefined && other?.isActive !== true;
  const line = (): string => {
    if (typing.length > 0) return typingLine(typing, nameOf, withId === null);
    if (view === null) return status === "failed" ? "Connecting…" : " ";
    if (withId !== null) {
      if (hasLeft) return "Not on the team any more";
      if (view.online.includes(withId)) return "online";
      const seenAt = view.lastHere[withId] ?? 0;
      return seenAt === 0 ? (other?.title ?? " ") || " " : lastSeen(seenAt, now);
    }
    const online = view.online.length;
    return [
      people === undefined ? "…" : plural(people.length, "person", "people"),
      online === 0 ? null : `${online} online`,
    ]
      .filter(Boolean)
      .join(", ");
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <ChatBar
        title={chat.name}
        line={line()}
        leading={<ChatPicture chat={chat} size={40} />}
        hint={withId === null ? "Who is in it, and its settings" : "Their details, and mute"}
        onPress={() =>
          router.push({ pathname: "/chats/[chatId]/info", params: { chatId: chat.id } })
        }
      >
        <RoundButton
          symbol={symbols.video}
          label="Video call"
          onPress={() => toast("Video calls are coming soon")}
        />
        <RoundButton
          symbol={symbols.call}
          label="Voice call"
          onPress={() => toast("Voice calls are coming soon")}
        />
      </ChatBar>
      {feed === null || view === null || view.isLoading ? (
        <RoomLoading status={status} />
      ) : (
        <ChatRoom
          key={chat.streamId}
          feed={feed}
          chatId={chat.id}
          chatName={chat.name}
          since={chat.since}
          isGroup={withId === null}
          goTo={at}
          welcome={welcome}
          closed={hasLeft ? `${firstName(chat.name)} isn't on the team any more.` : null}
        />
      )}
    </View>
  );
}
